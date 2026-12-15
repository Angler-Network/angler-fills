import { SourceChip } from "@/components/ui/source-chip";
import { SizeLadder } from "./size-ladder";
import { formatRateParts, formatUsdWhole } from "@/lib/shared/format";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { QuoteCheck } from "@/lib/headline/quote-check/quote-check-schema";
import { quoteDetailText, quotedSwapText } from "@/lib/headline/view/backtest/quote-check-text";
import { backtestQuoteLabel } from "@/lib/headline/view/backtest/quote-labels";
import { PROVIDERS } from "@/lib/shared/links";

type QuoteCheckLineProps = {
  check: QuoteCheck;
  costPool: BacktestResponse["costPool"];
  symbol: string;
};

/** A rate with its percent set first and its bps beside it, as every cost of the page reads. */
function Rate({ bps }: { bps: string }) {
  const { percent, basis } = formatRateParts(bps);
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="font-medium text-app-ink">{percent}</span> ({basis})
    </span>
  );
}

/**
 * The one cost every trade pays: from today's Jupiter quotes when they were read (each swap against a reference quote of
 * the same pair), else labelled as a fallback: the quote against Coingecko's price, or the pool model with no quote.
 */
export function QuoteCheckLine({ check, costPool, symbol }: QuoteCheckLineProps) {
  const { quote } = check;
  const pool = `${costPool.name}${costPool.dex === null ? "" : ` (${costPool.dex})`}`;
  const deepest =
    costPool.chosenAs === "deepest" ? `, the deepest credible pool of ${symbol}` : `, the main pool of ${symbol}`;
  return (
    <section aria-labelledby="quote-check-title" className="mt-4 flex flex-col gap-2 border-t border-app-hairline pt-4">
      <h3 id="quote-check-title" className="text-caption font-medium text-app-muted">
        Cost of each swap: live Jupiter quote
      </h3>
      {quote.status === "not_read" ? (
        <p className="text-control text-app-muted">
          <span className="text-app-warn">Fallback, no quote.</span> {quote.reason} Every trade pays the pool model
          instead: {check.estimatePerLegBps !== null && <Rate bps={check.estimatePerLegBps} />} a swap on the reserve of{" "}
          {pool}, {formatUsdWhole(costPool.reserveInUsd)} today{deepest}.
        </p>
      ) : (
        <>
          <p className="text-control text-app-muted">
            {quote.cost.method === "sized_quotes" && quote.sized !== null ? (
              <>
                <span className="text-app-ink">{backtestQuoteLabel(quote.quoteProvenance.readAt)}</span> at today&apos;s
                route: {quotedSwapText(check, symbol)} and selling it straight back costs{" "}
                <Rate bps={quote.cost.roundTripBps} /> for the round trip, network fees included.
                {quote.cost.entryImpactBps !== null &&
                  quote.cost.exitImpactBps !== null &&
                  quote.cost.routeBps !== null && (
                    <>
                      {" "}
                      Of that, the size moves the price <Rate bps={quote.cost.entryImpactBps} /> on the way in and{" "}
                      <Rate bps={quote.cost.exitImpactBps} /> on the way out, against a {quote.sized.referenceUsd} USD
                      quote of the same pair; <Rate bps={quote.cost.routeBps} /> is the route&apos;s pool fees and
                      spread, which a quote of any size pays.
                    </>
                  )}
              </>
            ) : (
              <>
                <span className="text-app-warn">Fallback, no sized quote.</span>{" "}
                <span className="text-app-ink">{backtestQuoteLabel(quote.quoteProvenance.readAt)}</span>:{" "}
                {quotedSwapText(check, symbol)} through Jupiter costs <Rate bps={quote.cost.entryBps} /> one way against
                Coingecko&apos;s price, fees included, counted for the exit too. The round trip is{" "}
                <Rate bps={quote.cost.roundTripBps} />.
              </>
            )}{" "}
            Every trade pays this, and the cost limit is checked against it. Quotes of the same pair a few minutes apart
            can differ by several bps.
          </p>
          <p className="text-caption text-app-muted">{quoteDetailText(quote, check.side, symbol)}</p>
          {quote.sized !== null && (
            <SizeLadder
              swap={{
                inputMint: quote.input.mint,
                outputMint: quote.output.mint,
                input: quote.input,
                referenceUsd: quote.sized.referenceUsd,
                networkFeeUsd: quote.networkFeeUsd,
              }}
            />
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceChip subject="Jupiter quotes" provider={{ name: "Jupiter" }} provenance={quote.quoteProvenance} />
            <SourceChip
              subject={quote.oneWay === null ? "Price that sets the quote's size" : "Prices the quote is held against"}
              provider={PROVIDERS.coingecko}
              provenance={quote.pricesProvenance}
              detail="each token at the price of its last trade in its main pool"
            />
          </div>
        </>
      )}
      <p className="text-caption text-app-faint">
        Today&apos;s cost: no source gives the cost a swap met at the time of a past headline, so every past trade pays
        today&apos;s route.
      </p>
    </section>
  );
}
