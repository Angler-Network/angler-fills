"use client";

import { GlancePrice } from "@/components/ui/compact-price";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { QueryState } from "@/hooks/use-api-query";
import { Badge } from "@/components/ui/badge";
import { ListedMark } from "@/components/ui/listed-mark";
import { TokenLogo } from "@/components/ui/token-logo";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import { type PoolsAnswer, type PoolView, poolRuleOfAnswer, SEARCH_MIN_LENGTH } from "@/lib/spot/api";
import { shortAddress } from "@/lib/solana/tokens";
import { formatUsdCompact } from "@/lib/shared/format";
import { type SearchToken, searchTokens } from "@/lib/spot/search-tokens";
import { isThinPool } from "@/lib/spot/pools/pools";
import { Notice } from "@/components/ui/notice";
import { StateFrame } from "@/components/ui/state-frame";
import { SearchX, TriangleAlert } from "lucide-react";

type TokenSearchProps = {
  text: string;
  onTextChange: (text: string) => void;
  results: QueryState<PoolsAnswer>;
  /** Addresses of the quote assets: a pool is listed under the other side of it. */
  quoteAssets: readonly string[];
  /** A token is picked: its most liquid pool opens. */
  onSelect: (pool: PoolView) => void;
};

/**
 * Each row is this tall, room for its three lines (name and price, address and listed mark, liquidity), and the list
 * shows this many, so no row is cut by the edge of the box.
 */
const ROW_REM = 4;
const ROWS_SHOWN = 6;

export function TokenSearch({ text, onTextChange, results, quoteAssets, onSelect }: TokenSearchProps) {
  const searching = text.trim().length >= SEARCH_MIN_LENGTH;
  const tokens =
    results.status === "ready"
      ? searchTokens(results.data.pools, text, new Set(quoteAssets), poolRuleOfAnswer(results.data))
      : [];
  const [highlighted, setHighlighted] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();
  const optionId = (index: number) => `${id}-option-${index}`;
  const active = Math.min(highlighted, tokens.length - 1);
  const open = searching && results.status === "ready" && tokens.length > 0;

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function choose(token: SearchToken) {
    onSelect(token.pool);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((active + step + tokens.length) % tokens.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const token = tokens[active];
      if (token) choose(token);
    } else if (event.key === "Escape") {
      onTextChange("");
    }
  }

  return (
    <div className="relative">
      <label htmlFor="token-search" className="sr-only">
        Search a token or pool
      </label>
      <input
        id="token-search"
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? optionId(active) : undefined}
        autoComplete="off"
        placeholder="Search a token or pool"
        value={text}
        onChange={(event) => {
          setHighlighted(0);
          onTextChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
        className="h-10 w-full max-w-md rounded-inset border border-app-field-border bg-app-field px-3 text-control text-app-ink accent-focus placeholder:text-app-faint"
      />
      {searching && (
        <div className="absolute z-10 mt-2 flex max-h-[min(28rem,calc(100dvh-14rem))] w-full max-w-md flex-col gap-2 overflow-y-auto overscroll-contain rounded-card border border-app-hairline-strong bg-app-dialog p-2 shadow-lg">
          {results.status === "error" && (
            <StateFrame compact icon={TriangleAlert} tone="danger" role="alert" heading="h3" title="The search failed">
              {results.message}
            </StateFrame>
          )}
          {(results.status === "loading" || results.status === "idle") && <Notice>Searching…</Notice>}
          {results.status === "ready" && tokens.length === 0 && (
            <StateFrame compact icon={SearchX} heading="h3" title="No match">
              No tokens found. Try a symbol, a name or a mint address.
            </StateFrame>
          )}
          {results.status === "ready" && tokens.length > 0 && (
            <ul
              ref={listRef}
              id={`${id}-list`}
              role="listbox"
              aria-label="Search results"
              className="overflow-y-auto"
              style={{ maxHeight: `${ROW_REM * ROWS_SHOWN}rem` }}
            >
              {tokens.map((token, index) => (
                <li
                  key={token.address}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => choose(token)}
                  style={{ height: `${ROW_REM}rem` }}
                  className={`flex cursor-pointer items-center gap-3 rounded-control px-2 ${
                    index === active ? "bg-app-hover" : ""
                  }`}
                >
                  <TokenLogo symbol={token.symbol} imageUrl={token.imageUrl} size="row" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-control text-app-ink">
                        {token.symbol}
                        {token.name !== token.symbol && (
                          <span className="text-caption text-app-muted"> {token.name}</span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-caption tabular-nums text-app-muted">
                        {isThinPool(token.pool, results.data.thinPoolLiquidityUsd) && <Badge tone="bad">Thin</Badge>}
                        <GlancePrice value={token.priceUsd} />
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-caption text-app-muted">
                      <span title={token.address} className="whitespace-nowrap">
                        {shortAddress(token.address)}
                      </span>
                      <ListedMark listed={token.listed} />
                    </span>
                    <span className="truncate text-caption tabular-nums text-app-muted">
                      {formatUsdCompact(token.liquidityUsd)} liquidity today in {token.pools}{" "}
                      {token.pools === 1 ? "pool" : "pools"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {results.status === "ready" && (
            <SourceChip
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
