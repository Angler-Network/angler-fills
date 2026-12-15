import { Card } from "@/components/ui/card";
import { SourceChip } from "@/components/ui/source-chip";
import { formatInteger, formatRate, formatUsd } from "@/lib/shared/format";
import { PROVIDERS, poolPageUrl } from "@/lib/shared/links";
import type { TxReport, TxSwapOutcome } from "@/lib/report/tx/tx-report-schema";
import { costBand } from "@/lib/report/view/tx/cost-band";
import type { CostRow } from "@/lib/report/view/swaps/row-types";
import { useCostTone } from "../cost-levels";
import { StatTile } from "../../ui/stat-tile";
import { SwapDetail } from "../swaps/swap-detail";

type TxCostProps = {
  report: TxReport;
  outcome: TxSwapOutcome;
  row: CostRow;
};

/** "4,157,373 lamports: base 10,000, priority 4,147,373, at SOL $71.54": grouped integers and a page-format price. */
function feeHint({ networkFee }: TxReport, row: CostRow): string {
  const lamports = (text: string) => formatInteger(Number(text));
  const total = `${lamports(networkFee.lamports)} lamports`;
  const parts =
    networkFee.baseLamports === null || networkFee.priorityLamports === null
      ? total
      : `${total}: base ${lamports(networkFee.baseLamports)}, priority ${lamports(networkFee.priorityLamports)}`;
  return row.networkFee.status === "priced"
    ? `${parts}, at SOL ${formatUsd(row.networkFee.solBenchmark.price)}`
    : parts;
}

function PoolLink({ network, pool, side }: { network: string; pool: TxSwapOutcome["pools"]["sold"]; side: string }) {
  if (pool === null) return <li>{side}: no CoinGecko trade of this transaction</li>;
  return (
    <li>
      {side}:{" "}
      <a
        href={poolPageUrl(network, pool.address)}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all underline"
      >
        {pool.dex} pool {pool.address}
      </a>
    </li>
  );
}

/** The cost of the swap against the market, with every input of the wallet report's row so it can be redone. */
export function TxCost({ report, outcome, row }: TxCostProps) {
  const fee = row.networkFee.status === "priced" ? formatUsd(row.networkFee.usd) : "unavailable";
  const tone = useCostTone().rate(row.costBps);
  const band = costBand(row);
  return (
    <Card title="Cost against the market" titleId="tx-cost-title">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Total cost"
          value={formatUsd(row.totalCost)}
          hint="Price cost plus network fee"
          valueClassName={tone}
        />
        <StatTile
          label="Cost"
          value={formatRate(row.costBps)}
          hint={
            band === null
              ? `Of ${formatUsd(row.valueIn)} paid, at the market price`
              : `Of ${formatUsd(row.valueIn)} paid, at the market price; ${formatRate(band.lowBps)} to ${formatRate(band.highBps)} within the reference minutes' low and high`
          }
          valueClassName={tone}
        />
        <StatTile
          label="Price cost"
          value={formatUsd(row.priceCost)}
          hint={`Value paid minus value received (${formatUsd(row.valueOut)})`}
        />
        <StatTile label="Network fee" value={fee} hint={feeHint(report, row)} />
      </dl>
      {row.status === "unreliable_market_price" && (
        <p className="text-control text-app-danger">
          The market price at that minute is unreliable for this swap (see the reasons under the row): the cost is
          shown, and the wallet report leaves such a swap out of its totals.
        </p>
      )}
      <SwapDetail
        legs={[row]}
        mostExpensive={null}
        network={report.network}
        symbols={report.tokenSymbols}
        label="Inputs of the cost"
        showExpected={false}
      />
      <ul className="flex flex-col gap-1 text-caption text-app-muted">
        <PoolLink network={report.network} pool={outcome.pools.sold} side="Price of the token paid" />
        <PoolLink network={report.network} pool={outcome.pools.bought} side="Price of the token received" />
        <li>{report.sources.marketPrice.note}</li>
        <li>
          The range bounds the price movement inside the reference minutes only. A thin pool&apos;s candles can sit off
          the price a swap meets on chain, and that moves the whole range; a swap made in this app is also measured
          against its arrival mid, in the row under the inputs.
        </li>
        <li>
          Thin liquidity compares the value paid with the thinner of those pools, today&apos;s liquidity, not at the
          swap&apos;s time.
        </li>
      </ul>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="Market prices and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={report.provenance.coingecko}
          detail="liquidity is today's value"
        />
      </div>
    </Card>
  );
}
