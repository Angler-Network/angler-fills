import { fractionToPercent } from "@/lib/base-units";
import { formatUsd, LIQUIDITY_USD_PLACES } from "@/lib/money";
import type { PreTrade } from "@/hooks/use-pre-trade";
import { shortAddress, type SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { Section } from "./section";
import { SourceNote } from "./source-note";
import { Notice } from "@/components/ui/notice";

type LiquiditySectionProps = {
  pool: PreTrade["pool"];
  liquidity: PreTrade["liquidity"];
  buyToken: SwapToken;
};

const SHARE_PLACES = 3;

export function LiquiditySection({ pool, liquidity, buyToken }: LiquiditySectionProps) {
  if (pool.status === "loading" || pool.status === "idle") {
    return (
      <Notice size="label" announce={false}>
        Reading pool liquidity from Coingecko…
      </Notice>
    );
  }
  if (pool.status === "error") {
    return (
      <Notice size="label" announce={false}>
        Pool liquidity is unavailable. {pool.message}
      </Notice>
    );
  }
  const { pool: main, provenance } = pool.data;
  if (main === null) {
    return (
      <Notice size="label" announce={false}>
        Coingecko lists no pool for {buyToken.symbol}.
      </Notice>
    );
  }
  const poolName = `${main.name}${main.dex === null ? "" : ` on ${main.dex}`}`;
  return (
    <Section title="Trade size against pool liquidity">
      <Row label={`Main pool on Coingecko: ${poolName}`}>
        {main.reserveInUsd === null ? "liquidity unknown" : formatUsd(main.reserveInUsd, LIQUIDITY_USD_PLACES)}
      </Row>
      {liquidity?.tradeShare != null && (
        <Row label="This trade, as a share of the pool">{`${fractionToPercent(liquidity.tradeShare, SHARE_PLACES)}%`}</Row>
      )}
      {liquidity?.flagged === true && (
        <Notice tone="error" size="label">
          Thin liquidity: a trade of {fractionToPercent(liquidity.threshold)}% of the pool or more moves the price.
          Expect a worse fill, or trade a smaller amount.
        </Notice>
      )}
      <SourceNote read={provenance}>
        Coingecko pool {shortAddress(main.address)}, the first pool it lists for the token. The liquidity is its current
        reserve in USD. The warning uses the report&apos;s threshold, but the report measures each swap against the pool
        that swap used.
      </SourceNote>
    </Section>
  );
}
