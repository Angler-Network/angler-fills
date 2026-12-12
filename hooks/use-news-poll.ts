"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { armPollUrl, type ArmNews, type PollCursor } from "@/lib/headline/arm/api";
import { matchNews } from "@/lib/headline/arm/matcher";
import { NOT_POLLED, type NewsPollState, pollAnswered, pollFailed } from "@/lib/headline/arm/poll-state";
import { readArmAnswer } from "@/lib/headline/arm/read-arm-answer";
import type { Rule } from "@/lib/headline/types";

/** One arming of a rule. Arming the same rule again is a new one, with a new state. */
export type Armed = { rule: Rule; id: number };

type Settled = NewsPollState & { armed: Armed };

/** After a failed poll (a rate limit among them) the next one waits this many intervals. */
const FAILED_POLL_WAIT_INTERVALS = 2;

/**
 * Polls our own route for the news of the rule's token while `armed` is not null. The first poll sets the cursor, which
 * is the time of arming: only news ingested at or after it can match. Each poll reads back over the lookback and the
 * seen set stops an item from triggering twice. Each next poll starts when the one before has ended, so polls never overlap. The
 * first match goes to `onMatch` and ends the polling: the caller disarms.
 */
export function useNewsPoll(armed: Armed | null, intervalMs: number, onMatch: (item: ArmNews) => void): NewsPollState {
  const [settled, setSettled] = useState<Settled | null>(null);
  const matched = useEffectEvent(onMatch);

  useEffect(() => {
    if (armed === null) return;
    const controller = new AbortController();
    const seen = new Set<number>();
    /** The last cursor, and the first one: the time of arming. */
    let cursor: PollCursor | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll(current: Armed) {
      const { rule } = current;
      let wait = intervalMs;
      try {
        const sent = cursor;
        const answer = await readArmAnswer(armPollUrl(rule.token, rule.minImportance, sent), controller.signal);
        cursor = { since: answer.cursor, after: sent?.after ?? answer.cursor };
        setSettled((previous) => ({
          armed: current,
          ...pollAnswered(previous?.armed === current ? previous : NOT_POLLED, answer, Date.now()),
        }));
        const [first] = matchNews(answer.items, {
          minImportance: rule.minImportance,
          sinceMs: Date.parse(cursor.after),
          seen,
        });
        if (first !== undefined) {
          seen.add(first.id);
          matched(first);
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Could not read the news.";
        setSettled((previous) => ({
          armed: current,
          ...pollFailed(previous?.armed === current ? previous : NOT_POLLED, message),
        }));
        wait = intervalMs * FAILED_POLL_WAIT_INTERVALS;
      }
      const nextPollAt = Date.now() + wait;
      setSettled((previous) => (previous?.armed === current ? { ...previous, nextPollAt } : previous));
      timer = setTimeout(() => void poll(current), wait);
    }

    void poll(armed);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [armed, intervalMs]);

  return settled !== null && settled.armed === armed ? settled : NOT_POLLED;
}
