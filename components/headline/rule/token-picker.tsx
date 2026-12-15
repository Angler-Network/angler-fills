"use client";

import { poolRuleOfAnswer } from "@/lib/spot/api";
import { ListedMark } from "@/components/ui/listed-mark";
import { TokenLogo } from "@/components/ui/token-logo";
import { SourceChip } from "@/components/ui/source-chip";
import { Notice } from "@/components/ui/notice";
import { PROVIDERS } from "@/lib/shared/links";
import { useTokenSearch } from "@/hooks/spot/use-token-search";
import { shortAddress } from "@/lib/solana/tokens";
import { SEARCH_MIN_LENGTH } from "@/lib/spot/api";
import { formatTokenPrice, formatUsdCompact } from "@/lib/shared/format";
import { searchTokens } from "@/lib/spot/search-tokens";

type TokenPickerProps = {
  /** Addresses of the quote assets: a search result is the other side of the pool. */
  quoteAssets: readonly string[];
  /** Live mode searches Coingecko; the demo has no recording of a search. */
  canSearch: boolean;
  onPick: (address: string) => void;
};

/** In live mode a search by name or symbol: nobody has to know a mint to test a token. */
export function TokenPicker({ quoteAssets, canSearch, onPick }: TokenPickerProps) {
  const search = useTokenSearch();
  const searching = canSearch && search.text.trim().length >= SEARCH_MIN_LENGTH;
  if (!canSearch) return null;
  return (
    <div className="flex flex-col gap-2">
      {canSearch && (
        <div className="flex flex-col gap-1">
          <label htmlFor="rule-token-search" className="text-caption text-app-muted">
            Search a token by name or symbol
          </label>
          <input
            id="rule-token-search"
            type="search"
            autoComplete="off"
            value={search.text}
            onChange={(event) => search.setText(event.target.value)}
            className="h-10 w-full rounded-inset border border-app-field-border bg-app-field px-3 text-control text-app-ink accent-focus"
          />
        </div>
      )}
      {searching && search.results.status === "error" && <Notice tone="error">{search.results.message}</Notice>}
      {searching && (search.results.status === "loading" || search.results.status === "idle") && (
        <Notice>Searching…</Notice>
      )}
      {searching && search.results.status === "ready" && (
        <SearchResults
          tokens={searchTokens(
            search.results.data.pools,
            search.text,
            new Set(quoteAssets),
            poolRuleOfAnswer(search.results.data),
          )}
          onPick={(address) => {
            search.setText("");
            onPick(address);
          }}
        />
      )}
      {searching && search.results.status === "ready" && (
        <SourceChip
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
  if (tokens.length === 0) return <Notice>No token found.</Notice>;
  return (
    <ul className="max-h-60 overflow-y-auto rounded-card border border-app-hairline">
      {tokens.map((token) => (
        <li key={token.address}>
          <button
            type="button"
            onClick={() => onPick(token.address)}
            className="flex w-full items-center justify-between gap-3 px-2 py-1.5 text-left hover:bg-app-hover"
          >
            <span className="flex items-center gap-2 text-control text-app-ink">
              <TokenLogo symbol={token.symbol} imageUrl={token.imageUrl} size="row" />
              {token.symbol} <span className="text-caption text-app-muted">{shortAddress(token.address)}</span>{" "}
              <ListedMark listed={token.listed} />
            </span>
            <span className="text-caption tabular-nums text-app-muted">
              {formatTokenPrice(token.priceUsd)} · {formatUsdCompact(token.liquidityUsd)} liquidity today
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
