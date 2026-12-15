import { Card } from "@/components/ui/card";
import { DATA_ROW, DataTable, PHONE_CARD, PHONE_LABEL } from "@/components/ui/data-table";
import { SourceChip } from "@/components/ui/source-chip";
import { formatRate, formatUsd, formatUsdCompact } from "@/lib/shared/format";
import { PROVIDERS, poolPageUrl } from "@/lib/shared/links";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { shortAddress } from "@/lib/solana/tokens";
import { useCostTone } from "../cost-levels";

type PoolTableProps = {
  pools: WalletReport["totals"]["byPool"];
  symbols: WalletReport["tokenSymbols"];
  /** The Coingecko network of the report: the pool link is a page on it. */
  network: string;
  provenance: WalletReport["provenance"]["coingecko"];
};

const HEADINGS = [
  "Token",
  "Pool",
  "Venue",
  "Swaps",
  "Sold worth (USD)",
  "Cost rate",
  "Pool liquidity today (USD)",
] as const;
const NUMERIC = new Set<string>(["Swaps", "Sold worth (USD)", "Cost rate", "Pool liquidity today (USD)"]);

/** Where the cost came from: each pool the wallet traded in, the dearest rate first, so the same token can be compared across pools. */
export function PoolTable({ pools, symbols, network, provenance }: PoolTableProps) {
  const tone = useCostTone();
  return (
    <Card gap="none" titleId="pools-title" title="Cost by pool">
      <DataTable
        scrollLabel="Cost by pool, scrolls sideways"
        labelledBy="pools-title"
        headings={HEADINGS}
        numeric={NUMERIC}
        compact
        cardsOnPhone
      >
        {pools.map((pool) => (
          <tr key={`${pool.key}-${pool.token}`} className={`${DATA_ROW} ${PHONE_CARD} whitespace-nowrap tabular-nums`}>
            <th scope="row" className="px-3 py-2 text-left font-normal max-md:hidden" title={pool.token}>
              {symbols[pool.token] ?? shortAddress(pool.token)}
            </th>
            <td className="px-3 py-2 max-md:col-start-1 max-md:row-start-1 max-md:p-0">
              <span className="block text-app-ink">
                {symbols[pool.token] ?? shortAddress(pool.token)} /{" "}
                {symbols[pool.pairedWith] ?? shortAddress(pool.pairedWith)}
              </span>
              <a
                href={poolPageUrl(network, pool.key)}
                target="_blank"
                rel="noopener noreferrer"
                title={pool.key}
                aria-label={`${pool.dex} pool ${shortAddress(pool.key)}, open its candles and liquidity at GeckoTerminal (new tab)`}
                className="font-mono text-caption text-app-muted underline underline-offset-2"
              >
                {shortAddress(pool.key)}
              </a>
            </td>
            <td className="px-3 py-2 text-app-muted max-md:col-start-1 max-md:row-start-2 max-md:p-0">{pool.dex}</td>
            <td
              data-label="Swaps"
              className={`px-3 py-2 text-right max-md:col-span-2 max-md:row-start-3 max-md:text-left ${PHONE_LABEL}`}
            >
              {pool.swaps}
            </td>
            <td
              data-label="Sold worth"
              className={`px-3 py-2 text-right max-md:col-span-2 max-md:row-start-4 max-md:text-left ${PHONE_LABEL}`}
            >
              {formatUsd(pool.valueIn)}
            </td>
            <td
              className={`px-3 py-2 text-right max-md:col-start-2 max-md:row-start-1 max-md:p-0 ${tone.rate(pool.costBps)}`}
              title={`${formatUsd(pool.totalCost)} of cost`}
            >
              {formatRate(pool.costBps)}
            </td>
            <td
              data-label="Liquidity today"
              className={`px-3 py-2 text-right max-md:col-span-2 max-md:row-start-5 max-md:text-left ${PHONE_LABEL}`}
            >
              {formatUsdCompact(pool.poolLiquidityUsd)}
            </td>
          </tr>
        ))}
      </DataTable>
      <div className="mt-3">
        <SourceChip
          subject="Sums of the swaps with a price; prices"
          provider={PROVIDERS.coingecko}
          provenance={provenance}
          detail="liquidity is today's value"
        />
      </div>
    </Card>
  );
}
