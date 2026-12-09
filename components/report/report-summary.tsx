import { formatBps, formatUsd, USD_PLACES } from "@/lib/money";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { CALL_BUDGET_REACHED } from "@/lib/coingecko/errors";
import { SourceLine } from "@/components/ui/source-line";
import { PROVIDERS } from "@/lib/links";
import { rpcLimitedText } from "@/lib/report/view/source-notes";
import { costTextClass } from "./cost-tone";
import { LeftOutTiles, leftOutCounters } from "./left-out-tiles";
import { StatTile } from "./stat-tile";
import { Card } from "@/components/ui/card";

type ReportSummaryProps = {
  totals: WalletReport["totals"];
  provenance: WalletReport["provenance"];
};

/** The overall figures and the counts of swaps that are not in them. */
export function ReportSummary({ totals, provenance }: ReportSummaryProps) {
  const { overall } = totals;
  const tone = costTextClass(overall.totalCost);
  const leftOut = leftOutCounters(totals);
  return (
    <Card gap="none" titleId="summary-title" title="What your swaps cost">
      {totals.swapsNetworkFeeRpcLimited > 0 && (
        <p role="status" className="mb-3 rounded-card bg-app-field p-3 text-label text-app-muted">
          {totals.swapsNetworkFeeRpcLimited === 1
            ? "The network fee of 1 swap is"
            : `The network fees of ${totals.swapsNetworkFeeRpcLimited} swaps are`}{" "}
          not in the total cost. A fee comes from the Solana RPC, and the free public RPC refuses reads when many
          arrive: {totals.transactionsNetworkFeeRpcLimited}{" "}
          {totals.transactionsNetworkFeeRpcLimited === 1 ? "transaction was" : "transactions were"} refused. Reload the
          report in a minute to read the rest; the fees already read are kept. A dedicated SOLANA_RPC_URL avoids this.
        </p>
      )}
      {overall.assumedUnitSwaps > 0 && (
        <p role="status" className="mb-3 rounded-card bg-app-field p-3 text-label text-app-muted">
          {overall.assumedUnitSwaps} {overall.assumedUnitSwaps === 1 ? "swap" : "swaps"} in the totals{" "}
          {overall.assumedUnitSwaps === 1 ? "has" : "have"} a tokenized stock whose unit the transaction could not
          settle (a route that returns to the same token nets to zero). The amounts are taken as raw. If they were the
          wallet&apos;s units, the total cost would move by up to {formatUsd(overall.assumedUnitBound, USD_PLACES)}.
        </p>
      )}
      {totals.swapsMultiplierNotRead > 0 && (
        <p role="status" className="mb-3 rounded-card bg-app-field p-3 text-label text-app-muted">
          {totals.swapsMultiplierNotRead} {totals.swapsMultiplierNotRead === 1 ? "swap is" : "swaps are"} left out of
          the totals: the multiplier of {totals.mintsMultiplierNotRead}{" "}
          {totals.mintsMultiplierNotRead === 1 ? "token" : "tokens"} could not be read because the Solana RPC did not
          serve the mint. Without it the unit of the amounts is not known and the cost could be off by the multiplier.
          Reload the report in a minute to read the rest; the mints already read are kept.
        </p>
      )}
      {totals.swapsWithUnreliableMarketPrice > 0 && (
        <p role="status" className="mb-3 rounded-card bg-app-field p-3 text-label text-app-muted">
          {totals.swapsWithUnreliableMarketPrice} {totals.swapsWithUnreliableMarketPrice === 1 ? "swap" : "swaps"} with
          an unreliable market price, {formatUsd(totals.unreliableTotalCost, USD_PLACES)}, not in the total. Each is
          listed below with its inputs and the reason.
        </p>
      )}
      {totals.swapsBudgetExhausted > 0 && (
        <p role="status" className="mb-3 rounded-card bg-app-field p-3 text-label text-app-muted">
          {totals.swapsBudgetExhausted} {totals.swapsBudgetExhausted === 1 ? "swap is" : "swaps are"} left out of the
          totals: {CALL_BUDGET_REACHED}. The wallet trades in more pools than one report may read; the swaps read first
          are priced, the others are listed as not read.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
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
        <LeftOutTiles counters={leftOut} />
      </dl>
      {leftOut.length === 0 && (
        <p className="mt-3 text-label text-app-muted">
          Every swap of the window is in the totals: each has a market price, a readable amount and its network fee.
        </p>
      )}
      <div className="mt-3 flex flex-col gap-0.5">
        <SourceLine
          subject="Market prices and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={provenance.coingecko}
          detail="liquidity is today's value"
        />
        <SourceLine
          subject="Network fees"
          provider={{ name: "Solana" }}
          provenance={provenance.solana}
          detail={rpcLimitedText(totals.transactionsNetworkFeeRpcLimited)}
        />
        <p className="text-label text-app-faint">
          The figures are computed by this app from the swaps below. Each row shows its own inputs.
        </p>
      </div>
    </Card>
  );
}
