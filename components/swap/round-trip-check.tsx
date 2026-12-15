"use client";

import { type RoundTripSwap, useRoundTripCheck } from "@/hooks/swap/use-round-trip-check";
import { formatRate } from "@/lib/shared/format";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";

/**
 * The swap's round trip on request, the figure a headline backtest charges a trade: buy at this size, sell what it
 * bought straight back, pool fees and both network fees included.
 */
export function RoundTripCheck({ swap }: { swap: RoundTripSwap }) {
  const { state, read } = useRoundTripCheck(swap);
  if (state.status === "ready") {
    return (
      <p className="text-caption tabular-nums text-app-muted">
        Round trip at this size, buying and selling straight back:{" "}
        <span className="font-medium text-app-ink">{formatRate(state.bps)}</span>, pool and network fees included. Read{" "}
        {formatUtcSecond(Math.floor(Date.parse(state.readAt) / MS_PER_SECOND))}.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={read}
        disabled={state.status === "loading"}
        className="accent-focus text-caption text-app-muted underline underline-offset-2 hover:text-app-ink disabled:opacity-50"
      >
        {state.status === "loading" ? "Reading the way back…" : "Check the round trip at this size"}
      </button>
      {state.status === "error" && (
        <span role="alert" className="text-caption text-app-danger">
          {state.message}
        </span>
      )}
    </div>
  );
}
