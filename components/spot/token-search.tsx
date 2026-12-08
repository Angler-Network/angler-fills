import type { QueryState } from "@/hooks/use-api-query";
import { Badge } from "@/components/ui/badge";
import { SourceLine } from "@/components/ui/source-line";
import { PROVIDERS } from "@/lib/links";
import { type PoolsAnswer, type PoolView, SEARCH_MIN_LENGTH } from "@/lib/spot/api";
import { shortAddress } from "@/lib/solana/tokens";
import { formatTokenPrice, formatUsdCompact } from "@/lib/spot/format";
import { searchTokens } from "@/lib/spot/search-tokens";
import { isThinPool } from "@/lib/spot/pools";
import { QueryNote } from "./query-note";

type TokenSearchProps = {
  text: string;
  onTextChange: (text: string) => void;
  results: QueryState<PoolsAnswer>;
  /** Addresses of the quote assets: a pool is listed under the other side of it. */
  quoteAssets: readonly string[];
  /** A token is picked: its most liquid pool opens. */
  onSelect: (pool: PoolView) => void;
};

export function TokenSearch({ text, onTextChange, results, quoteAssets, onSelect }: TokenSearchProps) {
  const searching = text.trim().length >= SEARCH_MIN_LENGTH;
  const tokens = results.status === "ready" ? searchTokens(results.data.pools, text, new Set(quoteAssets)) : [];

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
          {results.status === "ready" && tokens.length === 0 && <QueryNote>No tokens found.</QueryNote>}
          {results.status === "ready" && tokens.length > 0 && (
            <ul className="max-h-80 overflow-y-auto">
              {tokens.map((token) => (
                <li key={token.address}>
                  <button
                    type="button"
                    onClick={() => onSelect(token.pool)}
                    className="flex w-full items-center justify-between gap-3 rounded-control px-2 py-1.5 text-left hover:bg-app-hover"
                  >
                    <span className="text-body text-app-ink">
                      {token.symbol}{" "}
                      <span className="text-label text-app-muted" title={token.address}>
                        {shortAddress(token.address)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-label tabular-nums text-app-muted">
                      {!token.listed && <Badge tone="warn">Not a listed coin</Badge>}
                      {isThinPool(token.pool, results.data.thinPoolLiquidityUsd) && <Badge tone="warn">Thin</Badge>}
                      {formatTokenPrice(token.priceUsd)} · {formatUsdCompact(token.liquidityUsd)} liquidity
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {results.status === "ready" && (
            <SourceLine
              subject="Search results"
              provider={PROVIDERS.coingecko}
              provenance={results.data.provenance}
              detail="liquidity is today's value"
            />
          )}
        </div>
      )}
    </div>
  );
}
