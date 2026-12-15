"use client";

import { useEffect, useRef } from "react";
import type { QueryState } from "@/hooks/use-api-query";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { RulePatch } from "@/lib/headline/types";
import { BacktestContent } from "./backtest-content";
import type { RowReplay } from "../trades/row-replay";
import { Notice } from "@/components/ui/notice";

type BacktestPanelProps = {
  state: QueryState<BacktestResponse>;
  /** 0 for the run the page starts with. After a run the user starts, focus and view move to the heading. */
  runId: number;
  onChangeRule: (patch: RulePatch) => void;
  replay: RowReplay | null;
  /** Trade rows rendered before the reader asks for all of them. */
  tableMaxRows: number;
};

/** The backtest of the last run, under the rule form. */
export function BacktestPanel({ state, runId, onChangeRule, replay, tableMaxRows }: BacktestPanelProps) {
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
      <h2 id="backtest-title" ref={heading} tabIndex={-1} className="scroll-mt-4 text-setting-title outline-hidden">
        Backtest result
      </h2>
      {state.status === "loading" && (
        <Notice boxed>Reading the news and the pool&apos;s minute candles, then replaying the rule…</Notice>
      )}
      {state.status === "error" && (
        <Notice tone="error" boxed>
          {state.message}
        </Notice>
      )}
      {state.status === "ready" && (
        <BacktestContent
          response={state.data}
          onChangeRule={onChangeRule}
          replay={replay}
          tableMaxRows={tableMaxRows}
        />
      )}
    </section>
  );
}
