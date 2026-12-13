import { SourceChip } from "@/components/ui/source-chip";
import { formatRateParts, formatUsdWhole } from "@/lib/format";
import type { BacktestResponse } from "@/lib/headline/api";
import { formatUtcClock } from "@/lib/report/view/format-time";
import { MS_PER_SECOND } from "@/lib/time";
import type { QuoteCheck } from "@/lib/headline/quote-check-schema";
import {
  exitCostBps,
  modelVerdict,
  quoteDetailText,
  quotedSwapText,
  tradeCostPerSwapBps,
} from "@/lib/headline/view/quote-check-text";
import { PROVIDERS } from "@/lib/links";

type QuoteCheckLineProps = {
  check: QuoteCheck;
  costPool: BacktestResponse["costPool"];
  symbol: string;
};

/** When the quotes were read, to the minute: "07:31 UTC". */
function quoteTimeText(iso: string): string {
  const clock = formatUtcClock(Math.floor(Date.parse(iso) / MS_PER_SECOND));
  return `${clock.slice(0, 5)} UTC`;
}

const TONES = { ink: "text-app-ink", warn: "text-app-warn", muted: "text-app-muted" } as const;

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
 * The cost every trade pays per swap: today's Jupiter quote for one swap of the rule when it was read, else the pool
 * model on the reserve of the token's deepest credible pool. The other figure stands beside it, so a reader sees both.
 */
export function QuoteCheckLine({ check, costPool, symbol }: QuoteCheckLineProps) {
  const { quote } = check;
  const pool = `${costPool.name}${costPool.dex === null ? "" : ` (${costPool.dex})`}`;
  const deepest =
    costPool.chosenAs === "deepest" ? `, the deepest credible pool of ${symbol}` : `, the main pool of ${symbol}`;
  const model = (
    <>
      <Rate bps={check.estimatePerLegBps} /> a swap on the reserve of {pool}, {formatUsdWhole(costPool.reserveInUsd)}{" "}
      today{deepest}.
    </>
  );
  return (
    <section aria-labelledby="quote-check-title" className="mt-4 flex flex-col gap-2 border-t border-app-hairline pt-4">
      <h3 id="quote-check-title" className="text-caption font-medium text-app-muted">
        Cost of each swap: live Jupiter quote
      </h3>
      {quote.status === "not_read" ? (
        <p className="text-control text-app-muted">
          <span className="text-app-warn">Quote not read.</span> {quote.reason} Every trade pays the pool model instead:{" "}
          {model}
        </p>
      ) : (
        <>
          <p className="text-control text-app-muted">
            {quote.sized === null ? (
              <>
                {quotedSwapText(check, symbol)} through Jupiter now costs <Rate bps={quote.costBps} /> one way against
                Coingecko&apos;s price, fees included.
              </>
            ) : (
              <>
                Cost at today&apos;s route, quoted {quoteTimeText(quote.quoteProvenance.readAt)}:{" "}
                {quotedSwapText(check, symbol)} costs <Rate bps={tradeCostPerSwapBps(quote)} /> and selling it back{" "}
                <Rate bps={exitCostBps(quote)} />, against a {quote.sized.referenceUsd} USD quote of the same pair, with
                the network fee.
              </>
            )}{" "}
            Every trade pays this on its entry and its exit, and the cost limit is checked against it.
          </p>
          <p className="text-control text-app-muted">Without a quote, the pool model would count {model}</p>
          <p className={`text-control ${TONES[modelVerdict(check, quote).tone]}`}>{modelVerdict(check, quote).text}</p>
          <p className="text-caption text-app-muted">{quoteDetailText(quote, check.side, symbol)}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceChip subject="Jupiter quote" provider={{ name: "Jupiter" }} provenance={quote.quoteProvenance} />
            <SourceChip
              subject="Prices the quote is held against"
              provider={PROVIDERS.coingecko}
              provenance={quote.pricesProvenance}
              detail="each token at the price of its last trade in its main pool"
            />
          </div>
        </>
      )}
      <p className="text-caption text-app-faint">
        Both figures are today&apos;s: no source gives the cost a swap met at the time of a past headline.
      </p>
    </section>
  );
}
