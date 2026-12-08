"use client";

import { useCallback, useRef, useState } from "react";
import { type ArmNews, replayUrl } from "@/lib/headline/arm/api";
import { matchNews } from "@/lib/headline/arm/matcher";
import type { Rule } from "@/lib/headline/types";
import { isQuoteFresh } from "@/lib/swap/quote-guard";
import { type Evaluation, evaluateTrigger } from "./evaluate-trigger";
import { readArmAnswer } from "./read-arm-answer";
import { useNewsPoll, type NewsPollState } from "./use-news-poll";
import { useSolanaWallet } from "./use-solana-wallet";
import { type SubmitState, useSwapSubmit } from "./use-swap-submit";

export type TriggerState =
  | { status: "idle" }
  | { status: "checking"; item: ArmNews | null }
  | { status: "decided"; item: ArmNews; evaluation: Evaluation }
  | { status: "error"; item: ArmNews | null; message: string };

export type ArmOptions = {
  /** The rule of the last backtest. Null when none has been run. */
  rule: Rule | null;
  demoMode: boolean;
  pollSeconds: number;
  quoteMaxAgeSeconds: number;
};

export type HeadlineArm = {
  armed: boolean;
  /** Why the rule cannot be armed now, or null. */
  armBlock: string | null;
  poll: NewsPollState;
  trigger: TriggerState;
  sign: SubmitState;
  arm: () => void;
  disarm: () => void;
  replay: () => void;
};

const MS_PER_SECOND = 1000;
const CONNECT_WALLET = "Connect a wallet to arm the rule: it asks that wallet to sign.";
const QUOTE_EXPIRED = "The quote expired before the wallet could be asked. Nothing was signed.";
const GUARD_FAILED = "The guard could not run, so nothing was traded.";

/**
 * Arms the last backtested rule: polls its news while the page is open and, on a match, quotes the swap, runs the guard
 * and, when it allows, has the connected wallet sign. One trigger per news item, and the rule disarms after it (the
 * simpler of the two choices; arming again is one click). Demo mode polls nothing: `replay` feeds one recorded news item
 * through the same guard, and nothing is signed.
 */
export function useHeadlineArm({ rule, demoMode, pollSeconds, quoteMaxAgeSeconds }: ArmOptions): HeadlineArm {
  const { address } = useSolanaWallet();
  const { state: sign, submit, reset } = useSwapSubmit();
  // A rule that is run again is a new object, so arming applies to the last rule run and no other.
  const [armedRule, setArmedRule] = useState<Rule | null>(null);
  const [trigger, setTrigger] = useState<TriggerState>({ status: "idle" });
  const checking = useRef(false);

  const run = useCallback(
    async (ruleToRun: Rule, getItem: () => Promise<ArmNews>) => {
      if (checking.current) return;
      checking.current = true;
      reset();
      setTrigger({ status: "checking", item: null });
      const controller = new AbortController();
      let item: ArmNews | null = null;
      try {
        const news = await getItem();
        item = news;
        setTrigger({ status: "checking", item: news });
        const evaluation = await evaluateTrigger(ruleToRun, controller.signal);
        setTrigger({ status: "decided", item: news, evaluation });
        if (!evaluation.guard.allowed || demoMode) return;
        if (!isQuoteFresh(evaluation.quotedAt, Date.now(), quoteMaxAgeSeconds * MS_PER_SECOND)) {
          setTrigger({ status: "error", item: news, message: QUOTE_EXPIRED });
          return;
        }
        await submit(evaluation.quote);
      } catch (error) {
        const detail = error instanceof Error ? error.message : GUARD_FAILED;
        setTrigger({ status: "error", item, message: detail });
      } finally {
        checking.current = false;
      }
    },
    [demoMode, quoteMaxAgeSeconds, reset, submit],
  );

  const armed = rule !== null && armedRule === rule;
  const poll = useNewsPoll(armed ? rule : null, pollSeconds * MS_PER_SECOND, (item) => {
    setArmedRule(null);
    if (rule !== null) void run(rule, () => Promise.resolve(item));
  });

  const replay = useCallback(() => {
    if (rule === null) return;
    const fetchItem = async (): Promise<ArmNews> => {
      const answer = await readArmAnswer(replayUrl(rule.token, rule.minImportance), new AbortController().signal);
      const [first] = matchNews(answer.items, { minImportance: rule.minImportance, sinceMs: 0, seen: new Set() });
      if (first === undefined) throw new Error("No recorded headline matches the rule.");
      return first;
    };
    void run(rule, fetchItem);
  }, [rule, run]);

  const armBlock = demoMode
    ? "Demo mode does not poll live news."
    : rule === null
      ? "Run the backtest first: the rule that was run is the one that is armed."
      : address === null
        ? CONNECT_WALLET
        : null;

  return {
    armed,
    armBlock,
    poll,
    trigger,
    sign,
    arm: () => {
      if (armBlock === null && rule !== null) {
        setTrigger({ status: "idle" });
        reset();
        setArmedRule(rule);
      }
    },
    disarm: () => setArmedRule(null),
    replay,
  };
}
