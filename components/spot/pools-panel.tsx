import type { QueryState } from "@/hooks/use-api-query";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import { type PoolsAnswer, type PoolView, poolRuleOfAnswer } from "@/lib/spot/api";
import { isQuoteSide, rankPools, tableOrder } from "@/lib/spot/pools/main-pool";
import { PoolTable } from "./pool-table";
import { Notice } from "@/components/ui/notice";
import { RetryNotice } from "@/components/spot/retry-notice";
import { Card } from "@/components/ui/card";

type PoolsPanelProps = {
  pools: QueryState<PoolsAnswer>;
  tokenAddress: string;
  selectedAddress: string | undefined;
  onSelect: (pool: PoolView) => void;
};

type RankedTablesProps = {
  pools: PoolsAnswer;
  tokenAddress: string;
  selectedAddress: string | undefined;
  onSelect: (pool: PoolView) => void;
};

/**
 * The token's pools: the main pool of the one main-pool rule first, then the others by liquidity. Pools where the token is the quote side
 * ("X / Bonk" on a launchpad is a pool of X) are under "More pools", unless the token is never the base side.
 */
function RankedTables({ pools, tokenAddress, selectedAddress, onSelect }: RankedTablesProps) {
  const ranked = rankPools(pools.pools, tokenAddress, poolRuleOfAnswer(pools));
  const base = ranked.filter((pool) => !isQuoteSide(pool, tokenAddress));
  const shown = tableOrder(base.length > 0 ? base : ranked);
  const more = base.length > 0 ? ranked.filter((pool) => isQuoteSide(pool, tokenAddress)) : [];
  const table = (list: readonly PoolView[]) => (
    <PoolTable
      pools={list}
      tokenAddress={tokenAddress}
      selectedAddress={selectedAddress}
      thinLiquidityUsd={pools.thinPoolLiquidityUsd}
      mainAddress={ranked[0]?.address}
      maxLiquidityToVolume={pools.maxLiquidityToVolume}
      onSelect={onSelect}
    />
  );
  return (
    <>
      {table(shown)}
      {more.length > 0 && (
        <details open={more.some((pool) => pool.address === selectedAddress)} className="mt-2">
          <summary className="cursor-pointer text-control text-app-muted">
            More pools ({more.length}): the token is the quote side
          </summary>
          {table(more)}
        </details>
      )}
    </>
  );
}

export function PoolsPanel({ pools, tokenAddress, selectedAddress, onSelect }: PoolsPanelProps) {
  return (
    <Card label="Pools" title="Pools">
      {pools.status === "error" && <RetryNotice message={pools.message} onRetry={pools.retry} />}
      {(pools.status === "loading" || pools.status === "idle") && <Notice>Loading pools…</Notice>}
      {pools.status === "ready" && pools.data.pools.length === 0 && (
        <Notice>Coingecko lists no pools for this token.</Notice>
      )}
      {pools.status === "ready" && pools.data.pools.length > 0 && (
        <RankedTables
          pools={pools.data}
          tokenAddress={tokenAddress}
          selectedAddress={selectedAddress}
          onSelect={onSelect}
        />
      )}
      {pools.status === "ready" && (
        <SourceChip
          subject="Pools, price, liquidity and volume"
          provider={PROVIDERS.coingecko}
          provenance={pools.data.provenance}
          detail="liquidity is today's value"
        />
      )}
    </Card>
  );
}
