"use client";

import { GlancePrice } from "@/components/ui/compact-price";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ScrollTable } from "@/components/ui/scroll-table";
import type { PoolView } from "@/lib/spot/api";
import { formatUsdCompact } from "@/lib/shared/format";
import { liquidityNotCredible } from "@/lib/spot/pools/main-pool";
import { isThinPool, tokenPriceUsd } from "@/lib/spot/pools/pools";

type PoolTableProps = {
  pools: readonly PoolView[];
  /** The token on screen: the price column shows its side of each pool. */
  tokenAddress: string;
  selectedAddress: string | undefined;
  /** A pool with less liquidity than this (USD) gets the "thin" badge. */
  thinLiquidityUsd: string;
  /** The token's main pool, by the one rule of the page: it carries the "Main pool" tag wherever it is listed. */
  mainAddress: string | undefined;
  /** A pool that lists more liquidity than this times its 24h volume is flagged. */
  maxLiquidityToVolume: string;
  onSelect: (pool: PoolView) => void;
};

const UNIT_MARK = {
  converted: "wallet units, converted",
  already_wallet: "wallet units",
  ambiguous: "price as listed",
  not_decided: "price as listed",
  changes_in_span: "price as listed",
} as const;

const head = "px-1.5 py-1.5 sm:px-2 text-left text-[11px] font-medium text-app-faint";
const cell = "px-1.5 py-2 sm:px-2 text-control tabular-nums text-app-ink";

/** Rows a phone shows before "Show all": the list can be 20 rows long, and the swap card sits next to it. */
const PHONE_ROWS = 5;

export function PoolTable({
  pools,
  tokenAddress,
  selectedAddress,
  thinLiquidityUsd,
  mainAddress,
  maxLiquidityToVolume,
  onSelect,
}: PoolTableProps) {
  const [showAll, setShowAll] = useState(false);
  const hidden = (pool: PoolView, index: number) => !showAll && index >= PHONE_ROWS && pool.address !== selectedAddress;
  return (
    <>
      <ScrollTable label="Pool table, scrolls sideways">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-app-hairline">
              <th className={head}>Pool</th>
              <th className={`${head} hidden sm:table-cell`}>Venue</th>
              <th className={`${head} text-right`}>Price (USD)</th>
              <th className={`${head} text-right`}>
                Liquidity (USD)
                <span className="block font-normal">today</span>
              </th>
              <th className={`${head} text-right`}>24h volume (USD)</th>
            </tr>
          </thead>
          <tbody>
            {pools.map((pool, index) => (
              <tr
                key={pool.address}
                aria-selected={pool.address === selectedAddress}
                className={`border-b border-app-hairline last:border-b-0 hover:bg-app-hover ${
                  pool.address === selectedAddress ? "bg-app-selected" : ""
                } ${hidden(pool, index) ? "max-lg:hidden" : ""}`}
              >
                <td className={cell}>
                  <button
                    type="button"
                    onClick={() => onSelect(pool)}
                    className="whitespace-nowrap text-left text-app-ink hover:underline"
                  >
                    {pool.name}
                  </button>
                  {pool.address === mainAddress && (
                    <span className="mt-0.5 block">
                      <Badge
                        tone="neutral"
                        title="The pool the chart, the swap card and the backtest use for this token."
                      >
                        Main pool
                      </Badge>
                    </span>
                  )}
                  <span className="block text-caption text-app-muted sm:hidden">{pool.dex?.name ?? "Unknown"}</span>
                </td>
                <td className={`${cell} hidden text-app-muted sm:table-cell`}>{pool.dex?.name ?? "Unknown"}</td>
                <td className={`${cell} text-right`}>
                  <GlancePrice value={tokenPriceUsd(pool, tokenAddress)} />
                  {pool.scaledUi && (
                    <span className="block text-caption text-app-warn">{UNIT_MARK[pool.scaledUi.unit]}</span>
                  )}
                </td>
                <td className={`${cell} text-right`}>
                  {isThinPool(pool, thinLiquidityUsd) && (
                    <span className="mr-2">
                      <Badge tone="bad" title="Less liquidity than the limit: its price moves with a small trade.">
                        Thin
                      </Badge>
                    </span>
                  )}
                  {liquidityNotCredible(pool, maxLiquidityToVolume) && (
                    <span className="mr-2">
                      <Badge
                        tone="warn"
                        title={`This pool lists more than ${maxLiquidityToVolume} times its 24h volume as liquidity, so the figure is not credible and no trade is measured against it.`}
                      >
                        Liquidity not credible
                      </Badge>
                    </span>
                  )}
                  {formatUsdCompact(pool.reserveInUsd)}
                </td>
                <td className={`${cell} text-right`}>{formatUsdCompact(pool.volumeH24Usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      {pools.length > PHONE_ROWS && !showAll && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="h-9 rounded-control bg-app-chip px-3 text-control text-app-ink lg:hidden"
        >
          Show all {pools.length} pools
        </button>
      )}
    </>
  );
}
