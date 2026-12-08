"use client";

import { useEffect, useRef } from "react";
import type { QueryState } from "@/hooks/use-api-query";
import type { BacktestResponse } from "@/lib/headline/api";
import { BacktestContent } from "./backtest-content";

type BacktestPanelProps = {
  state: QueryState<BacktestResponse>;
  /** 0 for the run the page starts with. After a run the user starts, focus and view move to the heading. */
  runId: number;
  onUseSuggestion: (minImportance: number) => void;
};

/** The backtest of the last run, under the rule form. */
export function BacktestPanel({ state, runId, onUseSuggestion }: BacktestPanelProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const settled = state.status === "ready" || state.status === "error";

  useEffect(() => {
    if (runId === 0 || !settled) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [runId, settled]);

  if (state.status === "idle") return null;
  return (
    <section aria-labelledby="backtest-title" className="flex flex-col gap-4">
      <h2 id="backtest-title" ref={heading} tabIndex={-1} className="scroll-mt-4 text-title outline-hidden">
        Backtest result
      </h2>
      {state.status === "loading" && (
        <p role="status" className="rounded-card bg-app-card p-4 text-body text-app-muted">
          Reading the news and the pool&apos;s minute candles, then replaying the rule…
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="rounded-card bg-app-card p-4 text-body text-app-down">
          {state.message}
        </p>
      )}
      {state.status === "ready" && <BacktestContent response={state.data} onUseSuggestion={onUseSuggestion} />}
    </section>
  );
}
