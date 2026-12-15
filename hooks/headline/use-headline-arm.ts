"use client";

import { useCallback, useRef, useState } from "react";
import { type ArmNews, replayUrl } from "@/lib/headline/arm/api";
import { edgeArmBlock, edgeGateOf } from "@/lib/headline/arm/edge-gate";
import { type Evaluation, evaluateTrigger } from "@/lib/headline/arm/evaluate-trigger";
import { announceMatch, askNotificationPermission } from "@/lib/headline/arm/match-alert";
import { matchNews } from "@/lib/headline/arm/matcher";
import { readArmAnswer } from "@/lib/headline/arm/read-arm-answer";
import { shownTrigger } from "@/lib/headline/arm/shown-trigger";
import type { GuardEvidence } from "@/lib/headline/edge";
import type { Rule } from "@/lib/headline/types";
import type { NewsPollState } from "@/lib/headline/arm/poll-state";
import { type Armed, useNewsPoll } from "./use-news-poll";
import { useSolanaWallet } from "../use-solana-wallet";
import { type SubmitState, useSwapSubmit } from "../swap/use-swap-submit";
import { MS_PER_SECOND } from "@/lib/shared/time";

export type TriggerState =
  | { status: "idle" }
  | { status: "checking"; item: ArmNews | null }
  /**
   * `unsent` says why an allowed trade did not reach the wallet. The item stays, so it can be tried again. `matchedAtMs`:
   * client time when the rule matched the item (a poll's answer, or the click of a replay).
   */
  | { status: "decided"; item: ArmNews; evaluation: Evaluation; unsent: string | null; matchedAtMs: number }
  | { status: "error"; item: ArmNews | null; message: string };

export type ArmOptions = {
  /** The rule of the last backtest. Null when none has been run. */
  rule: Rule | null;
  /** The median move of the last backtest's headlines, for the guard. Null until that backtest is read: nothing is armed or replayed without it. */
  edge: GuardEvidence | null;
  /** The headlines of the last backtest, newest first: what a replay uses outside demo mode (`replayHeadlines`). */
  headlines: readonly ArmNews[];
  demoMode: boolean;
  pollSeconds: number;
  quoteMaxAgeSeconds: number;
};

export type HeadlineArm = {
  armed: boolean;
  /** Why the rule cannot be armed now, or null. */
  armBlock: string | null;
  /** The user accepted to arm the rule with the cost check only. Cleared when another rule is run. */
  edgeConfirmed: boolean;
  confirmEdge: (confirmed: boolean) => void;
  poll: NewsPollState;
  trigger: TriggerState;
  sign: SubmitState;
  /** The trigger on screen is a replay of a past headline: nothing was or will be sent. */
  replayed: boolean;
  /** A trigger is being checked or waits for the wallet: a replay or a new arming has to wait. */
  busy: boolean;
  /** The matched item can be sent to the wallet again: its guard is run again on a new quote. */
  canRetry: boolean;
  arm: () => void;
  disarm: () => void;
  replay: () => void;
  /** Replays the headline of one trade row, by news id. */
  replayItem: (newsId: string) => void;
  retry: () => void;
};

const SELL_NOT_ARMED =
  "A sell rule is tested here, not armed: arming would sell from your wallet, which this version does not do. Set the side to buy to arm or replay.";
const CONNECT_WALLET = "Connect a wallet to arm the rule: it asks that wallet to sign.";
const GUARD_FAILED = "The guard could not run, so nothing was traded.";
const NOT_CONNECTED = "wallet not connected";
const BUSY = "A headline matched while another check was running, so it was not sent. Try again.";

/**
 * Arms the last backtested rule: polls its news while the page is open and, on a match, quotes the swap, runs the guard
 * and, when it allows, has the connected wallet sign. One trigger per news item, and the rule disarms after it (the
 * simpler of the two choices; arming again is one click). A matched item is never dropped: when it is not sent, the page
 * says why and keeps it for a retry. Demo mode polls nothing: `replay` feeds one recorded news item through the same
 * guard, and nothing is signed.
 */
export function useHeadlineArm({
  rule,
  edge,
  headlines,
  demoMode,
  pollSeconds,
  quoteMaxAgeSeconds,
}: ArmOptions): HeadlineArm {
  const { address } = useSolanaWallet();
  const { state: sign, submit, reset } = useSwapSubmit();
  // A rule that is run again is a new object, so arming applies to the last rule run and no other. Each arming has its own id, so its poll state is new.
  const [armed, setArmed] = useState<Armed | null>(null);
  const armCount = useRef(0);
  const [lastTrigger, setTrigger] = useState<TriggerState>({ status: "idle" });
  // The rule the last trigger was checked for: its decision is shown only while that rule is the page's.
  const [checkedFor, setCheckedFor] = useState<Rule | null>(null);
  const [replayed, setReplayed] = useState(false);
  // The rule whose unchecked edge the user accepted: a rule run again has to be accepted again.
  const [edgeConfirmedFor, setEdgeConfirmedFor] = useState<Rule | null>(null);
  const checking = useRef(false);

  const run = useCallback(
    async (ruleToRun: Rule, edgeToRun: GuardEvidence, getItem: () => Promise<ArmNews>, send: boolean) => {
      if (checking.current) {
        const dropped = await getItem().catch(() => null);
        setCheckedFor(ruleToRun);
        setTrigger({ status: "error", item: dropped, message: BUSY });
        return;
      }
      checking.current = true;
      reset();
      setCheckedFor(ruleToRun);
      setTrigger({ status: "checking", item: null });
      let item: ArmNews | null = null;
      try {
        const news = await getItem();
        const matchedAtMs = Date.now();
        item = news;
        setTrigger({ status: "checking", item: news });
        const evaluation = await evaluateTrigger(ruleToRun, edgeToRun, demoMode, new AbortController().signal);
        const allowed = evaluation.guard.allowed && evaluation.quote !== null;
        const unsent = allowed && send && !demoMode && address === null ? NOT_CONNECTED : null;
        setTrigger({ status: "decided", item: news, evaluation, unsent, matchedAtMs });
        if (!allowed || !send || demoMode || unsent !== null || evaluation.quote === null) return;
        const validUntil = evaluation.quotedAt + quoteMaxAgeSeconds * MS_PER_SECOND;
        await submit(evaluation.quote, validUntil);
      } catch (error) {
        const detail = error instanceof Error ? error.message : GUARD_FAILED;
        setTrigger({ status: "error", item, message: detail });
      } finally {
        checking.current = false;
      }
    },
    [address, demoMode, quoteMaxAgeSeconds, reset, submit],
  );

  const isArmed = rule !== null && armed?.rule === rule;
  const poll = useNewsPoll(isArmed ? armed : null, pollSeconds * MS_PER_SECOND, (item) => {
    setArmed(null);
    setReplayed(false);
    if (rule !== null && edge !== null) void run(rule, edge, () => Promise.resolve(item), true);
    announceMatch(item.title);
  });

  const busy = lastTrigger.status === "checking" || sign.status === "signing";
  const trigger: TriggerState = shownTrigger(lastTrigger, checkedFor, rule, sign.status === "signing");

  /** Replays the headline `fetchFor` finds through the matcher, a real quote and the guard, and never sends. */
  const replayWith = useCallback(
    (fetchFor: (ruleToRun: Rule) => Promise<ArmNews>) => {
      // A replay must not take the place of a real trigger that is being checked or waits for the wallet.
      if (rule === null || edge === null || rule.side === "sell" || checking.current || sign.status === "signing")
        return;
      setReplayed(true);
      void run(rule, edge, () => fetchFor(rule), false);
    },
    [edge, rule, run, sign.status],
  );

  const replay = useCallback(
    () =>
      replayWith(async (ruleToRun) => {
        const found = demoMode
          ? (await readArmAnswer(replayUrl(ruleToRun), new AbortController().signal)).items
          : headlines;
        const [first] = matchNews(found, {
          minImportance: ruleToRun.minImportance,
          sinceMs: 0,
          seen: new Set(),
        }).reverse();
        if (first === undefined) {
          throw new Error(
            demoMode
              ? "No recorded headline matches the rule."
              : "No headline of the backtest result matches the rule. Run a backtest that lists trades.",
          );
        }
        return first;
      }),
    [demoMode, headlines, replayWith],
  );

  /** Replays one headline of the backtest result, the one of a trade row, through the matcher, a real quote and the guard. */
  const replayItem = useCallback(
    (newsId: string) =>
      replayWith(async (ruleToRun) => {
        const [first] = matchNews(
          headlines.filter((item) => String(item.id) === newsId),
          { minImportance: ruleToRun.minImportance, sinceMs: 0, seen: new Set() },
        );
        if (first === undefined) throw new Error("This headline does not match the rule.");
        return first;
      }),
    [headlines, replayWith],
  );

  const matched = trigger.status === "decided" || trigger.status === "error" ? trigger.item : null;
  const allowedUnsent =
    trigger.status === "decided" &&
    trigger.evaluation.guard.allowed &&
    sign.status !== "sent" &&
    sign.status !== "signing";
  const canRetry = !demoMode && !replayed && matched !== null && (allowedUnsent || trigger.status === "error");

  const edgeConfirmed = rule !== null && edgeConfirmedFor === rule;

  const armBlock =
    rule?.side === "sell"
      ? SELL_NOT_ARMED
      : demoMode
        ? "Demo mode does not poll live news."
        : rule === null
          ? "Run the backtest first: the rule that was run is the one that is armed."
          : edge === null
            ? "Wait for the backtest to finish: the guard needs its median move."
            : address === null
              ? CONNECT_WALLET
              : edgeArmBlock(edgeGateOf(edge), edgeConfirmed);

  return {
    armed: isArmed,
    armBlock,
    edgeConfirmed,
    confirmEdge: (confirmed) => setEdgeConfirmedFor(confirmed ? rule : null),
    poll,
    trigger,
    sign,
    replayed,
    busy,
    canRetry,
    arm: () => {
      if (armBlock === null && rule !== null && edge !== null) {
        setTrigger({ status: "idle" });
        setReplayed(false);
        reset();
        askNotificationPermission();
        armCount.current += 1;
        setArmed({ rule, id: armCount.current });
      }
    },
    disarm: () => setArmed(null),
    replay,
    replayItem,
    retry: () => {
      if (rule !== null && edge !== null && matched !== null)
        void run(rule, edge, () => Promise.resolve(matched), true);
    },
  };
}
