"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { armPollUrl, type ArmNews, type PollCursor } from "@/lib/headline/arm/api";
import { matchNews } from "@/lib/headline/arm/matcher";
import { NOT_POLLED, type NewsPollState, pollAnswered, pollFailed } from "@/lib/headline/arm/poll-state";
import { readArmAnswer } from "@/lib/headline/arm/read-arm-answer";
import type { Rule } from "@/lib/headline/types";

type Settled = NewsPollState & { rule: Rule };

/** After a failed poll (a rate limit among them) the next one waits this many intervals. */
const FAILED_POLL_WAIT_INTERVALS = 2;

/**
 * Polls our own route for the news of the rule's token while `rule` is not null. The first poll sets the cursor, which
 * is the time of arming: only news ingested at or after it can match. Each poll reads back over the lookback and the
 * seen set stops an item from triggering twice. Each next poll starts when the one before has ended, so polls never overlap. The
 * first match goes to `onMatch` and ends the polling: the caller disarms.
 */
export function useNewsPoll(rule: Rule | null, intervalMs: number, onMatch: (item: ArmNews) => void): NewsPollState {
  const [settled, setSettled] = useState<Settled | null>(null);
  const matched = useEffectEvent(onMatch);

  useEffect(() => {
    if (rule === null) return;
    const controller = new AbortController();
    const seen = new Set<number>();
    /** The last cursor, and the first one: the time of arming. */
    let cursor: PollCursor | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll(armed: Rule) {
      let wait = intervalMs;
      try {
        const sent = cursor;
        const answer = await readArmAnswer(armPollUrl(armed.token, armed.minImportance, sent), controller.signal);
        cursor = { since: answer.cursor, after: sent?.after ?? answer.cursor };
        setSettled((previous) => ({
          rule: armed,
          ...pollAnswered(previous?.rule === armed ? previous : NOT_POLLED, answer, Date.now()),
        }));
        const [first] = matchNews(answer.items, {
          minImportance: armed.minImportance,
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
          rule: armed,
          ...pollFailed(previous?.rule === armed ? previous : NOT_POLLED, message),
        }));
        wait = intervalMs * FAILED_POLL_WAIT_INTERVALS;
      }
      const nextPollAt = Date.now() + wait;
      setSettled((previous) => (previous?.rule === armed ? { ...previous, nextPollAt } : previous));
      timer = setTimeout(() => void poll(armed), wait);
    }

    void poll(rule);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [rule, intervalMs]);

  return settled !== null && settled.rule === rule ? settled : NOT_POLLED;
}
