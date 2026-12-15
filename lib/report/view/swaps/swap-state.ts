import type { ReportRow } from "../../schema/report-schema";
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

export const FEE_NOT_READ_LABEL = "Fee not read";

/**
 * What the line says when the transaction's network fee was not read (its lamports are null), so a reader sees which
 * transactions the "fees read" count leaves out. Null when the fee was read.
 */
export function groupFeeNote(group: SwapGroup): string | null {
  if (!group.legs.some((leg) => leg.swap.networkFeeLamports === null)) return null;
  return group.priced.length > 0
    ? "The network fee of this swap could not be read, so its cost leaves the fee out"
    : "The network fee of this swap could not be read";
}
