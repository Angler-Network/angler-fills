"use client";

import { Badge } from "@/components/ui/badge";
import { SourceLine } from "@/components/ui/source-line";
import { QueryNote } from "@/components/spot/query-note";
import { PROVIDERS } from "@/lib/links";
import { useTokenSearch } from "@/hooks/use-token-search";
import { shortAddress } from "@/lib/solana/tokens";
import { SEARCH_MIN_LENGTH } from "@/lib/spot/api";
import { formatTokenPrice, formatUsdCompact } from "@/lib/spot/format";
import { searchTokens } from "@/lib/spot/search-tokens";

export type TokenOption = { address: string; symbol: string };

type TokenPickerProps = {
  /** The tokens the demo has data for. */
  recorded: readonly TokenOption[];
  /** Addresses of the quote assets: a search result is the other side of the pool. */
  quoteAssets: readonly string[];
  /** Live mode searches Coingecko; the demo has no recording of a search. */
  canSearch: boolean;
  onPick: (address: string) => void;
};

/** Recorded tokens as buttons, and in live mode a search by name or symbol: nobody has to know a mint to test a token. */
export function TokenPicker({ recorded, quoteAssets, canSearch, onPick }: TokenPickerProps) {
  const search = useTokenSearch();
  const searching = canSearch && search.text.trim().length >= SEARCH_MIN_LENGTH;
  return (
    <div className="flex flex-col gap-2">
      {recorded.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Recorded tokens">
          <span className="text-label text-app-muted">Recorded:</span>
          {recorded.map((token) => (
            <button
              key={token.address}
              type="button"
              onClick={() => onPick(token.address)}
              className="rounded-control bg-app-chip px-2 py-1 text-label text-app-ink hover:bg-app-hover"
              title={token.address}
            >
              {token.symbol}
            </button>
          ))}
        </div>
      )}
      {canSearch && (
        <div className="flex flex-col gap-1">
          <label htmlFor="rule-token-search" className="text-label text-app-muted">
            Search a token by name or symbol
          </label>
          <input
            id="rule-token-search"
            type="search"
            autoComplete="off"
            value={search.text}
            onChange={(event) => search.setText(event.target.value)}
            className="h-10 w-full rounded-inset border border-app-field-border bg-app-field px-3 text-body text-app-ink outline-hidden"
          />
        </div>
      )}
      {searching && search.results.status === "error" && <QueryNote tone="error">{search.results.message}</QueryNote>}
      {searching && (search.results.status === "loading" || search.results.status === "idle") && (
        <QueryNote>Searching…</QueryNote>
      )}
      {searching && search.results.status === "ready" && (
        <SearchResults
          tokens={searchTokens(search.results.data.pools, search.text, new Set(quoteAssets))}
          onPick={(address) => {
            search.setText("");
            onPick(address);
          }}
        />
      )}
      {searching && search.results.status === "ready" && (
        <SourceLine
          subject="Search results"
          provider={PROVIDERS.coingecko}
          provenance={search.results.data.provenance}
          detail="liquidity is today's value"
        />
      )}
    </div>
  );
}

function SearchResults({
  tokens,
  onPick,
}: {
  tokens: ReturnType<typeof searchTokens>;
  onPick: (address: string) => void;
}) {
  if (tokens.length === 0) return <QueryNote>No token found.</QueryNote>;
  return (
    <ul className="max-h-60 overflow-y-auto rounded-card border border-app-hairline">
      {tokens.map((token) => (
        <li key={token.address}>
          <button
            type="button"
            onClick={() => onPick(token.address)}
            className="flex w-full items-center justify-between gap-3 px-2 py-1.5 text-left hover:bg-app-hover"
          >
            <span className="text-body text-app-ink">
              {token.symbol} <span className="text-label text-app-muted">{shortAddress(token.address)}</span>{" "}
              {!token.listed && <Badge tone="warn">Not a listed coin</Badge>}
            </span>
            <span className="text-label tabular-nums text-app-muted">
              {formatTokenPrice(token.priceUsd)} · {formatUsdCompact(token.liquidityUsd)} liquidity
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
