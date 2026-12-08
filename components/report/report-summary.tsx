import { formatBps, formatUsd, parseDecimal, USD_PLACES } from "@/lib/money";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { costTextClass } from "./cost-tone";
import { StatTile } from "./stat-tile";

type ReportSummaryProps = {
  totals: WalletReport["totals"];
};

function unreliableHint(totals: ReportSummaryProps["totals"]): string {
  const base =
    "An old market price, or a thin pool with a fill far from the market: listed with their cost and the reason, left out of the totals";
  const fee = totals.unreliableNetworkFee;
  return parseDecimal(fee).gt(0) ? `${base}. Their network fee, ${formatUsd(fee, USD_PLACES)}, is left out too` : base;
}

/** The overall figures and the counts of swaps that are not in them. */
export function ReportSummary({ totals }: ReportSummaryProps) {
  const { overall } = totals;
  const tone = costTextClass(overall.totalCost);
  return (
    <section aria-labelledby="summary-title" className="rounded-card bg-app-card p-4">
      <h2 id="summary-title" className="mb-3 text-title">
        What your swaps cost
      </h2>
      {totals.swapsNetworkFeeRpcLimited > 0 && (
        <p role="status" className="mb-3 rounded-card bg-app-field p-3 text-label text-app-muted">
          Total cost excludes the network fee of {totals.swapsNetworkFeeRpcLimited}{" "}
          {totals.swapsNetworkFeeRpcLimited === 1 ? "swap" : "swaps"} ({totals.transactionsNetworkFeeRpcLimited}{" "}
          {totals.transactionsNetworkFeeRpcLimited === 1 ? "transaction" : "transactions"} to read again): the Solana
          RPC did not serve the reads. Reload the report in a minute to read the rest; the fees already read are kept. A
          dedicated SOLANA_RPC_URL avoids this.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Total cost"
          value={formatUsd(overall.totalCost, USD_PLACES)}
          hint={`Price cost ${formatUsd(overall.priceCost, USD_PLACES)} plus network fee ${formatUsd(overall.networkFee, USD_PLACES)}`}
          valueClassName={tone}
        />
        <StatTile
          label="Cost"
          value={formatBps(overall.costBps)}
          hint={`Of ${formatUsd(overall.valueIn, USD_PLACES)} sold at the market price`}
          valueClassName={tone}
        />
        <StatTile label="Swaps priced" value={String(overall.swaps)} hint="In the totals below" />
        <StatTile
          label="Without network fee"
          value={String(totals.swapsWithoutNetworkFee)}
          hint="Priced, but the fee could not be read: their cost is the price cost alone"
        />
        <StatTile
          label="No market price"
          value={String(totals.swapsWithoutMarketPrice)}
          hint="No candle near the swap: left out of the totals"
        />
        <StatTile
          label="Unreliable market price"
          value={String(totals.swapsWithUnreliableMarketPrice)}
          hint={unreliableHint(totals)}
        />
        <StatTile
          label="Invalid amount"
          value={String(totals.swapsWithInvalidAmount)}
          hint="A zero, negative or unreadable amount: left out of the totals"
        />
        <StatTile
          label="Excluded anomalous"
          value={String(totals.excludedAnomalous)}
          hint="Trades Coingecko flags as anomalous: not in the report"
        />
      </dl>
    </section>
  );
}
