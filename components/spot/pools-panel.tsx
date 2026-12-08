import type { QueryState } from "@/hooks/use-api-query";
import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import type { PoolView } from "@/lib/spot/api";
import { PoolTable } from "./pool-table";
import { QueryNote } from "./query-note";

type PoolsPanelProps = {
  pools: QueryState<PoolView[]>;
  tokenAddress: string;
  selectedAddress: string | undefined;
  onSelect: (pool: PoolView) => void;
};

export function PoolsPanel({ pools, tokenAddress, selectedAddress, onSelect }: PoolsPanelProps) {
  return (
    <section className="flex flex-col gap-3 rounded-card bg-app-card p-4" aria-label="Pools">
      <h2 className="text-title text-app-ink">Pools</h2>
      {pools.status === "error" && <QueryNote tone="error">{pools.message}</QueryNote>}
      {(pools.status === "loading" || pools.status === "idle") && <QueryNote>Loading pools…</QueryNote>}
      {pools.status === "ready" && pools.data.length === 0 && (
        <QueryNote>Coingecko lists no pools for this token.</QueryNote>
      )}
      {pools.status === "ready" && pools.data.length > 0 && (
        <PoolTable
          pools={pools.data}
          tokenAddress={tokenAddress}
          selectedAddress={selectedAddress}
          onSelect={onSelect}
        />
      )}
      <CoingeckoAttribution subject="Pools, liquidity and volume" />
    </section>
  );
}
