import { formatBps, formatUsd, LIQUIDITY_USD_PLACES } from "../../money";
import { SECONDS_PER_MINUTE } from "../../time";
import type { UnreliableRow } from "./row-types";

type Reason = UnreliableRow["reasons"][number];

const SIDE_LABELS: Record<Extract<Reason, { rule: "stale_price" }>["side"], string> = {
  sold_token: "sold token",
  bought_token: "bought token",
};

function minutes(seconds: number): string {
  return `${seconds / SECONDS_PER_MINUTE} min`;
}

/** How long the pool had no trade before the swap, as the row shows it next to a market price. */
export function ageText(ageSeconds: number | null): string {
  return ageSeconds === null ? "no earlier candle" : `age ${minutes(ageSeconds)}`;
}

/** One line per rule that failed, with the numbers it compared and its limit, so the reader can redo the check. */
export function reasonText(reason: Reason): string {
  switch (reason.rule) {
    case "stale_price": {
      const age =
        reason.ageSeconds === null
          ? "Coingecko returned no candle before the swap"
          : `the last trade before the swap ended ${minutes(reason.ageSeconds)} earlier`;
      return `The market price of the ${SIDE_LABELS[reason.side]} is old: ${age}, the limit is ${minutes(reason.maxAgeSeconds)}.`;
    }
    case "thin_pool_far_fill":
      return `Thin pool and a fill far from the market: the pool holds ${formatUsd(reason.poolLiquidityUsd, LIQUIDITY_USD_PLACES)} today, below the minimum of ${formatUsd(reason.minPoolLiquidityUsd, LIQUIDITY_USD_PLACES)}, and the fill is ${formatBps(reason.deviationBps)} from the market price, above the limit of ${formatBps(String(reason.maxPriceDeviationBps))}.`;
  }
}
