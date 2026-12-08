import { AnglerAttribution } from "@/components/attribution/angler-attribution";
import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import type { BacktestResponse } from "@/lib/headline/api";
import { candleSpanText, newsSpanText } from "@/lib/headline/view/spans";
import { formatUsd, formatUsdPrice, LIQUIDITY_USD_PLACES } from "@/lib/money";
import { formatUtcIso, formatUtcSecond } from "@/lib/report/view/format-time";

type BacktestSourcesProps = {
  response: BacktestResponse;
};

/** What the backtest read, what it covers and the inputs it shares across trades, so a row can be redone. */
export function BacktestSources({ response }: BacktestSourcesProps) {
  const { token, pool, news, candles, sol, result } = response;
  return (
    <section aria-labelledby="sources-title" className="flex flex-col gap-3 rounded-card bg-app-card p-4">
      <h2 id="sources-title" className="text-title">
        What the backtest ran on
      </h2>
      <dl className="flex flex-col gap-3 text-body">
        <div>
          <dt className="text-app-ink">News of {token.coinName ?? token.symbol}</dt>
          <dd className="text-label text-app-muted">{newsSpanText(news)}</dd>
          <dd className="text-label text-app-faint">
            {news.fetched} items for the ticker {token.symbol}, {news.matched} that name the coin. A trade is entered
            from the time Angler read the news (ingested), never from its publication time.
          </dd>
        </div>
        <div>
          <dt className="text-app-ink">Pool candles: {pool.name}</dt>
          <dd className="break-all font-mono text-label text-app-faint">{pool.address}</dd>
          <dd className="text-label text-app-muted">{candleSpanText(candles, news.from)}</dd>
          {pool.notice !== null && <dd className="text-label text-app-down">{pool.notice}</dd>}
        </div>
        <div>
          <dt className="text-app-ink">Pool liquidity, today&apos;s value</dt>
          <dd className="text-label text-app-muted">
            {formatUsd(result.pool.liquidityUsd, LIQUIDITY_USD_PLACES)} read {formatUtcIso(response.asOf)}. Coingecko
            gives no earlier value, so a pool that was deeper or thinner at the time of the news is mispriced.
          </dd>
        </div>
        <div>
          <dt className="text-app-ink">Network fee</dt>
          <dd className="text-label text-app-muted">
            {sol === null
              ? `${response.networkFeeLamports} lamports per swap. No SOL price was found, so the fee is left out of the cost.`
              : `${response.networkFeeLamports} lamports per swap at ${formatUsdPrice(sol.priceUsd)} per SOL, the close of the ${formatUtcSecond(sol.candleTime)} minute candle of ${sol.poolName}.`}
          </dd>
        </div>
      </dl>
      <p className="text-label text-app-faint">
        The cost is an estimate, not a fill: the price impact of the size on the pool&apos;s liquidity (constant
        product) plus the network fee, for the entry swap and the exit swap.
      </p>
      <div className="flex flex-col gap-1">
        <CoingeckoAttribution subject="Prices, pools and liquidity" />
        <AnglerAttribution subject="News" />
      </div>
    </section>
  );
}
