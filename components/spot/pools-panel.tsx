import type { QueryState } from "@/hooks/use-api-query";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/links";
import type { PoolsAnswer, PoolView } from "@/lib/spot/api";
import { PoolTable } from "./pool-table";
import { Notice } from "@/components/ui/notice";
import { RetryNotice } from "@/components/ui/retry-notice";
import { Card } from "@/components/ui/card";

type PoolsPanelProps = {
  pools: QueryState<PoolsAnswer>;
  tokenAddress: string;
  selectedAddress: string | undefined;
  onSelect: (pool: PoolView) => void;
};

export function PoolsPanel({ pools, tokenAddress, selectedAddress, onSelect }: PoolsPanelProps) {
  return (
    <Card label="Pools" title="Pools">
      {pools.status === "error" && <RetryNotice message={pools.message} onRetry={pools.retry} />}
      {(pools.status === "loading" || pools.status === "idle") && <Notice>Loading pools…</Notice>}
      {pools.status === "ready" && pools.data.pools.length === 0 && (
        <Notice>Coingecko lists no pools for this token.</Notice>
      )}
      {pools.status === "ready" && pools.data.pools.length > 0 && (
        <PoolTable
          pools={pools.data.pools}
          tokenAddress={tokenAddress}
          selectedAddress={selectedAddress}
          thinLiquidityUsd={pools.data.thinPoolLiquidityUsd}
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
