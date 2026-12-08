import type { QueryState } from "@/hooks/use-api-query";
import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import { type PoolView, SEARCH_MIN_LENGTH } from "@/lib/spot/api";
import { formatUsdCompact } from "@/lib/spot/format";
import { QueryNote } from "./query-note";

type TokenSearchProps = {
  text: string;
  onTextChange: (text: string) => void;
  results: QueryState<PoolView[]>;
  onSelect: (pool: PoolView) => void;
};

export function TokenSearch({ text, onTextChange, results, onSelect }: TokenSearchProps) {
  const searching = text.trim().length >= SEARCH_MIN_LENGTH;

  return (
    <div className="relative">
      <label htmlFor="token-search" className="sr-only">
        Search a token or pool
      </label>
      <input
        id="token-search"
        type="search"
        autoComplete="off"
        placeholder="Search a token or pool"
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        className="h-10 w-full max-w-md rounded-inset border border-app-field-border bg-app-field px-3 text-body text-app-ink outline-hidden placeholder:text-app-faint"
      />
      {searching && (
        <div className="absolute z-10 mt-2 flex w-full max-w-md flex-col gap-2 rounded-card border border-app-hairline-strong bg-app-dialog p-2 shadow-lg">
          {results.status === "error" && <QueryNote tone="error">{results.message}</QueryNote>}
          {(results.status === "loading" || results.status === "idle") && <QueryNote>Searching…</QueryNote>}
          {results.status === "ready" && results.data.length === 0 && <QueryNote>No pools found.</QueryNote>}
          {results.status === "ready" && results.data.length > 0 && (
            <ul className="max-h-80 overflow-y-auto">
              {results.data.map((pool) => (
                <li key={pool.address}>
                  <button
                    type="button"
                    onClick={() => onSelect(pool)}
                    className="flex w-full items-center justify-between gap-3 rounded-control px-2 py-1.5 text-left hover:bg-app-hover"
                  >
                    <span className="text-body text-app-ink">
                      {pool.name} <span className="text-app-muted">{pool.dex?.name}</span>
                    </span>
                    <span className="text-label tabular-nums text-app-muted">
                      {formatUsdCompact(pool.reserveInUsd)} liquidity
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <CoingeckoAttribution subject="Search results" />
        </div>
      )}
    </div>
  );
}
