import { GlancePrice } from "@/components/ui/compact-price";
import { ListedMark } from "@/components/ui/listed-mark";
import { SourceChip } from "@/components/ui/source-chip";
import { TokenLogo } from "@/components/ui/token-logo";
import { Badge } from "@/components/ui/badge";
import { formatSignedPercent } from "@/lib/shared/format";
import { PROVIDERS } from "@/lib/shared/links";
import { parseDecimal } from "@/lib/shared/money";
import type { Provenance } from "@/lib/shared/provenance";
import type { SwapToken } from "@/lib/solana/tokens";
import type { PoolView } from "@/lib/spot/api";
import { tokenPriceUsd, tokenSide } from "@/lib/spot/pools/pools";

type TokenHeaderProps = {
  token: SwapToken;
  /** The pool on screen: its price and its 24 hour change are the header's. */
  pool: PoolView | undefined;
  /** Where and when the pool's figures were read. */
  provenance: Provenance | undefined;
};

/** The change of the pool's base token: a quote token's change is not the pool's figure, so it has none here. */
function changeOf(pool: PoolView, mint: string): string | null {
  return tokenSide(pool, mint) === "base" ? (pool.priceChangeH24Percent ?? null) : null;
}

/** The token on screen: logo, symbol, name, whether Coingecko lists it, its price and how it moved in 24 hours. */
export function TokenHeader({ token, pool, provenance }: TokenHeaderProps) {
  const info = pool && [pool.baseToken, pool.quoteToken].find((side) => side.address === token.mint);
  const price = pool ? tokenPriceUsd(pool, token.mint) : null;
  const change = pool ? changeOf(pool, token.mint) : null;
  const tone =
    change === null
      ? ""
      : parseDecimal(change).gt(0)
        ? "text-app-up"
        : parseDecimal(change).lt(0)
          ? "text-app-down"
          : "text-app-muted";
  return (
    <div role="group" aria-label={`${token.symbol} price`} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <TokenLogo symbol={token.symbol} imageUrl={info?.imageUrl} size="header" />
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 text-setting-title text-app-ink">
          {token.symbol}
          {info !== undefined && info.name !== token.symbol && (
            <span className="text-control font-normal text-app-muted">{info.name}</span>
          )}
        </h2>
        {info !== undefined && (
          <p className="flex flex-wrap items-center gap-1.5">
            <ListedMark listed={info.coingeckoCoinId !== undefined} />
            {token.scaledUi && (
              <Badge tone="neutral" title="A tokenized stock: your wallet shows its amount times a multiplier.">
                Tokenized stock
              </Badge>
            )}
          </p>
        )}
      </div>
      {price !== null && (
        <p className="flex items-baseline gap-2 tabular-nums">
          <span className="text-metric-lg text-app-ink">
            <GlancePrice value={price} />
          </span>
          {change !== null && (
            <span className={`text-control font-semibold ${tone}`}>{formatSignedPercent(change)} 24h</span>
          )}
        </p>
      )}
      {price !== null && provenance !== undefined && (
        <SourceChip subject="Price and 24h change" provider={PROVIDERS.coingecko} provenance={provenance} />
      )}
    </div>
  );
}
