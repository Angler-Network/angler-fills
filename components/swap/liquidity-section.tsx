import { fractionToPercent } from "@/lib/base-units";
import { formatUsd, LIQUIDITY_USD_PLACES } from "@/lib/money";
import type { PreTrade } from "@/hooks/use-pre-trade";
import { shortAddress, type SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { SourceNote } from "./source-note";

type LiquiditySectionProps = {
  pool: PreTrade["pool"];
  liquidity: PreTrade["liquidity"];
  buyToken: SwapToken;
};

const SHARE_PLACES = 3;

export function LiquiditySection({ pool, liquidity, buyToken }: LiquiditySectionProps) {
  if (pool.status === "loading" || pool.status === "idle") {
    return <p className="text-label text-app-muted">Reading pool liquidity from Coingecko…</p>;
  }
  if (pool.status === "error") {
    return <p className="text-label text-app-muted">Pool liquidity is unavailable: Coingecko could not be read.</p>;
  }
  const { pool: main, asOf } = pool.data;
  if (main === null) {
    return <p className="text-label text-app-muted">Coingecko lists no pool for {buyToken.symbol}.</p>;
  }
  const poolName = `${main.name}${main.dex === null ? "" : ` on ${main.dex}`}`;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-label font-semibold text-app-ink">Trade size against pool liquidity</h3>
      <Row label={`Main pool on Coingecko: ${poolName}`}>
        {main.reserveInUsd === null ? "liquidity unknown" : formatUsd(main.reserveInUsd, LIQUIDITY_USD_PLACES)}
      </Row>
      {liquidity?.tradeShare != null && (
        <Row label="This trade, as a share of the pool">{`${fractionToPercent(liquidity.tradeShare, SHARE_PLACES)}%`}</Row>
      )}
      {liquidity?.flagged === true && (
        <p role="alert" className="text-label text-app-down">
          Thin liquidity: a trade of {fractionToPercent(liquidity.threshold)}% of the pool or more moves the price.
          Expect a worse fill, or trade a smaller amount.
        </p>
      )}
      <SourceNote asOf={asOf}>
        Coingecko pool {shortAddress(main.address)}, the first pool it lists for the token. The liquidity is its current
        reserve in USD. The warning uses the report&apos;s threshold, but the report measures each swap against the pool
        that swap used.
      </SourceNote>
    </div>
  );
}
