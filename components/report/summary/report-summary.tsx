import { formatRate, formatUsd } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import { rpcLimitedText } from "@/lib/report/view/summary/source-notes";
import { useCostTone } from "../cost-levels";
import { LeftOutTiles, leftOutCounters } from "./left-out-tiles";
import { StatTile } from "../../ui/stat-tile";
import { Card } from "@/components/ui/card";

type ReportSummaryProps = {
  totals: WalletReport["totals"];
  provenance: WalletReport["provenance"];
};

/** "Base $X, priority $Y", and the part of the fee that could not be split (signatures not read), if any. */
function feePartsText(parts: WalletReport["totals"]["networkFeeParts"]): string {
  if (parts === undefined) return "Base and priority not split";
  const split = `Base ${formatUsd(parts.base)}, priority ${formatUsd(parts.priority)}`;
  return parseDecimal(parts.unsplit).isZero() ? split : `${split}, ${formatUsd(parts.unsplit)} not split`;
}

/** The overall figures and the counts of swaps that are not in them. */
export function ReportSummary({ totals, provenance }: ReportSummaryProps) {
  const { overall } = totals;
  const tone = useCostTone().rate(overall.costBps);
  const leftOut = leftOutCounters(totals);
  return (
    <Card gap="none" titleId="summary-title" title="What your swaps cost">
      {overall.assumedUnitSwaps > 0 && (
        <p role="status" className="mb-3 rounded-inset bg-app-field p-3 text-caption text-app-muted">
          {overall.assumedUnitSwaps} {overall.assumedUnitSwaps === 1 ? "swap" : "swaps"} in the totals{" "}
          {overall.assumedUnitSwaps === 1 ? "has" : "have"} a tokenized stock whose unit the transaction could not
          settle (a route that returns to the same token nets to zero). The amounts are taken as raw. If they were the
          wallet&apos;s units, the total cost would move by up to {formatUsd(overall.assumedUnitBound)}.
        </p>
      )}
      {totals.swapsWithUnreliableMarketPrice > 0 && (
        <p role="status" className="mb-3 rounded-inset bg-app-field p-3 text-caption text-app-muted">
          {totals.swapsWithUnreliableMarketPrice} {totals.swapsWithUnreliableMarketPrice === 1 ? "swap" : "swaps"} with
          an unreliable market price, {formatUsd(totals.unreliableTotalCost)}, not in the total. Each is listed below
          with its inputs and the reason.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        <StatTile
          label="Total cost"
          value={formatUsd(overall.totalCost)}
          hint={`Price cost ${formatUsd(overall.priceCost)} plus network fee ${formatUsd(overall.networkFee)}`}
          valueClassName={tone}
        />
        <StatTile
          label="Cost"
          value={formatRate(overall.costBps)}
          hint={`Of ${formatUsd(overall.valueIn)} sold at the market price`}
          valueClassName={tone}
        />
        <StatTile
          label="Network fee"
          value={formatUsd(overall.networkFee)}
          hint={feePartsText(totals.networkFeeParts)}
        />
        <StatTile label="Swaps counted" value={String(overall.swaps)} hint="In the totals below" />
        <LeftOutTiles counters={leftOut} />
      </dl>
      {leftOut.length === 0 && (
        <p className="mt-3 text-caption text-app-muted">
          Every swap of the window is in the totals: each has a market price, a readable amount and its network fee.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="Market prices and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={provenance.coingecko}
          detail="liquidity is today's value"
        />
        <SourceChip
          subject="Network fees"
          provider={{ name: "Solana" }}
          provenance={provenance.solana}
          detail={rpcLimitedText(totals.transactionsNetworkFeeRpcLimited)}
        />
        <p className="w-full text-caption text-app-faint">
          The figures are computed by this app from the swaps below. Each row shows its own inputs.
        </p>
      </div>
    </Card>
  );
}
