import { formatTokenPrice, formatUsdWhole, formatInteger } from "@/lib/shared/format";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { linkRuleText } from "@/lib/headline/view/backtest/news/news-counts";
import { poolLabel } from "@/lib/headline/view/backtest/pool-label";
import { costMethodText } from "@/lib/headline/view/backtest/cost-method-text";
import { candleSpanText, newsSpanText } from "@/lib/headline/view/backtest/news/spans";
import { priceUnitText } from "@/lib/solana/scaled-ui/scaled-unit";
import { readStampText } from "@/lib/shared/format-read-time";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { Card } from "@/components/ui/card";

type BacktestSourcesProps = {
  response: BacktestResponse;
};

/** What the backtest read, what it covers and the inputs it shares across trades, so a row can be redone. */
export function BacktestSources({ response }: BacktestSourcesProps) {
  const { token, pool, costPool, news, candles, sol, result } = response;
  return (
    <Card titleId="sources-title" title="What the backtest ran on">
      <dl className="flex flex-col gap-3 text-control">
        <div>
          <dt className="text-app-ink">News of {token.stock?.company ?? token.coinName ?? token.symbol}</dt>
          <dd className="text-caption text-app-muted">{newsSpanText(news)}</dd>
          <dd className="text-caption text-app-faint">
            {linkRuleText(news, token)} A trade is entered from the time Angler read the news, never from its
            publication time.
          </dd>
        </div>
        <div>
          <dt className="text-app-ink">Pool candles: {pool.name}</dt>
          <dd className="break-all font-mono text-caption text-app-faint">{pool.address}</dd>
          {pool.transactionsH24 !== null && (
            <dd className="text-caption text-app-muted">
              The listed pool of this token with the most trades in the last 24 hours ({pool.transactionsH24}), not the
              deepest: a pool that trades rarely leaves headlines with no price.
            </dd>
          )}
          <dd className="text-caption text-app-muted">{candleSpanText(candles)}</dd>
          {pool.notice !== null && <dd className="text-caption text-app-down">{pool.notice}</dd>}
          {pool.scaledUi && (
            <dd className="text-caption text-app-muted">{priceUnitText(pool.scaledUi, token.symbol)}</dd>
          )}
        </div>
        <div>
          <dt className="text-app-ink">Pool liquidity, today&apos;s value: {poolLabel(costPool)}</dt>
          <dd className="break-all font-mono text-caption text-app-faint">{costPool.address}</dd>
          <dd className="text-caption text-app-muted">
            {formatUsdWhole(result.pool.liquidityUsd)}, {readStampText(response.poolProvenance)}. Coingecko gives no
            earlier value, so a pool that was deeper or thinner at the time of the news is mispriced.
          </dd>
          <dd className="text-caption text-app-muted">
            {costPool.method} The thin-liquidity share of the guard is measured against this pool.
          </dd>
        </div>
        <div>
          <dt className="text-app-ink">Network fee</dt>
          <dd className="text-caption text-app-muted">
            {sol === null
              ? `${formatInteger(response.networkFeeLamports)} lamports per swap. No SOL price was found, so the fee is left out of the cost.`
              : `${formatInteger(response.networkFeeLamports)} lamports per swap at ${formatTokenPrice(sol.priceUsd)} per SOL: the close so far of the ${formatUtcSecond(sol.candleTime)} minute candle of ${sol.poolName}. The newest candle is the minute the window ends in, so it may still be forming.`}
          </dd>
        </div>
      </dl>
      <p className="text-caption text-app-faint">{costMethodText(response.quoteCheck.quote)}</p>
    </Card>
  );
}
