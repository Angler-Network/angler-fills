import { formatUsd } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { StatTile } from "../../ui/stat-tile";

type LeftOutTilesProps = {
  totals: WalletReport["totals"];
};

function unreliableHint(totals: LeftOutTilesProps["totals"]): string {
  const base =
    "An old market price, or a fill far from the market price: listed with their cost and the reason, left out of the totals";
  const fee = totals.unreliableNetworkFee;
  return parseDecimal(fee).gt(0) ? `${base}. Their network fee, ${formatUsd(fee)}, is left out too` : base;
}

type Counter = ReturnType<typeof leftOutCounters>[number];

/** The kinds of swap that are not fully in the totals, with the swaps of each; a kind with none is not listed. */
export function leftOutCounters(totals: LeftOutTilesProps["totals"]) {
  return [
    {
      label: "Without network fee",
      count: totals.swapsWithoutNetworkFee,
      hint: "Has a price, but the fee could not be read: their cost is the price cost alone",
    },
    {
      label: "No market price",
      count: totals.swapsWithoutMarketPrice,
      hint: "No candle near the swap: left out of the totals",
    },
    { label: "Unreliable market price", count: totals.swapsWithUnreliableMarketPrice, hint: unreliableHint(totals) },
    {
      label: "Invalid amount",
      count: totals.swapsWithInvalidAmount,
      hint: "A zero, negative or unreadable amount: left out of the totals",
    },
    {
      label: "Multiplier not read",
      count: totals.swapsMultiplierNotRead,
      hint: "A Token-2022 mint the RPC did not serve: the unit of the amounts is unknown, left out of the totals",
    },
    {
      label: "Not read (call budget)",
      count: totals.swapsBudgetExhausted,
      hint: "The report spent its Coingecko call budget before this swap: left out of the totals",
    },
    {
      label: "Excluded anomalous",
      count: totals.excludedAnomalous,
      hint: "Trades Coingecko flags as anomalous: not in the report",
    },
  ].filter((counter) => counter.count > 0);
}

export function LeftOutTiles({ counters }: { counters: Counter[] }) {
  return counters.map((counter) => (
    <StatTile key={counter.label} label={counter.label} value={String(counter.count)} hint={counter.hint} />
  ));
}
