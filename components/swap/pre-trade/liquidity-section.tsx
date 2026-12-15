import { formatPercent, formatUsdWhole } from "@/lib/shared/format";
import type { PreTrade } from "@/hooks/swap/use-pre-trade";
import { shortAddress, type SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { Section } from "./section";
import { SourceNote } from "./source-note";
import { Notice } from "@/components/ui/notice";

type LiquiditySectionProps = {
  pool: PreTrade["pool"];
  liquidity: PreTrade["liquidity"];
  token: SwapToken;
};

export function LiquiditySection({ pool, liquidity, token }: LiquiditySectionProps) {
  if (pool.status === "loading" || pool.status === "idle") {
    return (
      <Notice size="caption" announce={false}>
        Reading pool liquidity from Coingecko…
      </Notice>
    );
  }
  if (pool.status === "error") {
    return (
      <Notice size="caption" announce={false}>
        Pool liquidity is unavailable. {pool.message}
      </Notice>
    );
  }
  const { pool: main, provenance } = pool.data;
  if (main === null) {
    return (
      <Notice size="caption" announce={false}>
        Coingecko lists no pool for {token.symbol}.
      </Notice>
    );
  }
  const poolName = `${main.name}${main.dex === null ? "" : ` on ${main.dex}`}`;
  return (
    <Section title="Trade size against pool liquidity">
      <Row label={`Liquidity today, main pool on Coingecko: ${poolName}`}>
        {main.reserveInUsd === null ? "liquidity unknown" : formatUsdWhole(main.reserveInUsd)}
      </Row>
      {liquidity?.tradeShare != null && (
        <Row label="This trade, as a share of the pool">{formatPercent(liquidity.tradeShare)}</Row>
      )}
      {liquidity?.flagged === true && (
        <Notice tone="error" size="caption">
          Thin liquidity: a trade of {formatPercent(liquidity.threshold)} of the pool or more moves the price. Expect a
          worse fill, or trade a smaller amount.
        </Notice>
      )}
      <SourceNote read={provenance}>
        Coingecko pool {shortAddress(main.address)}, the main pool of the token: the pool of the table and the chart,
        the one with the most trades in 24 hours among those whose liquidity is credible. The liquidity is its current
        reserve in USD. The warning uses the report&apos;s threshold, but the report measures each swap against the pool
        that swap used.
      </SourceNote>
    </Section>
  );
}
