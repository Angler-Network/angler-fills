import type { ReportRow } from "../ingest/report-schema";
import type { SwapGroup } from "./swap-groups";

type Tone = "neutral" | "warn" | "bad";

export type SwapState = { tone: Tone; label: string; title: string };

/** The one word a row's line carries; the detail under it says the rest. */
function rowState(row: ReportRow): SwapState {
  switch (row.status) {
    case "priced":
      if (row.thinLiquidity.flagged === true) {
        return { tone: "bad", label: "Thin pool", title: "The trade is a large share of the pool's liquidity today" };
      }
      if (row.networkFee.status === "unavailable") {
        return { tone: "warn", label: "No fee", title: "The network fee could not be read; it is not in the cost" };
      }
      return { tone: "neutral", label: "Priced", title: "In the totals" };
    case "unreliable_market_price":
      return { tone: "warn", label: "Unreliable price", title: "Not in the totals: the market price is unreliable" };
    case "no_market_price":
      return { tone: "warn", label: "No market price", title: "Not in the totals: no usable candle near the swap" };
    case "invalid_amount":
      return { tone: "warn", label: "Invalid amount", title: "Not in the totals: an amount is zero or unreadable" };
    case "multiplier_not_read":
      return { tone: "warn", label: "Multiplier not read", title: "Not in the totals: the token's unit is unknown" };
    case "budget_exhausted":
      return {
        tone: "warn",
        label: "Not read",
        title: "Not in the totals: the report spent its Coingecko call budget",
      };
  }
}

/** The state of the first leg that is not plainly priced, so a leg that needs a look is not hidden behind a good one. */
export function groupState(group: SwapGroup): SwapState {
  const states = group.legs.map(rowState);
  return states.find((state) => state.label !== "Priced") ?? states[0] ?? { tone: "neutral", label: "", title: "" };
}
