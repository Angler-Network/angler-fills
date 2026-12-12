import { SourceChip } from "@/components/ui/source-chip";
import { formatRateParts } from "@/lib/format";
import type { QuoteCheck } from "@/lib/headline/quote-check-schema";
import { quoteDetailText, quotedSwapText, quoteVerdict } from "@/lib/headline/view/quote-check-text";
import { PROVIDERS } from "@/lib/links";

type QuoteCheckLineProps = {
  check: QuoteCheck;
  symbol: string;
};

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
 * Today's Jupiter quote for one swap of the rule, next to the backtest's estimate of one swap from today's reserve. Both
 * are today's figures, so the line checks the estimate's method, not a past trade.
 */
export function QuoteCheckLine({ check, symbol }: QuoteCheckLineProps) {
  const { quote } = check;
  const estimate = (
    <>
      This backtest estimates <Rate bps={check.estimatePerLegBps} /> per swap from the pool&apos;s reserve today.
    </>
  );
  return (
    <section aria-labelledby="quote-check-title" className="mt-4 flex flex-col gap-2 border-t border-app-hairline pt-4">
      <h3 id="quote-check-title" className="text-caption font-medium text-app-muted">
        Cost check against a live Jupiter quote
      </h3>
      {quote.status === "not_read" ? (
        <p className="text-body text-app-muted">
          <span className="text-app-warn">Quote not read.</span> {quote.reason} {estimate}
        </p>
      ) : (
        <>
          <p className="text-body text-app-muted">
            {quotedSwapText(check, symbol)} through Jupiter now costs <Rate bps={quote.costBps} /> one way, fees
            included. {estimate}
          </p>
          <p className={`text-body ${TONES[quoteVerdict(quote).tone]}`}>{quoteVerdict(quote).text}</p>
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
        The trades keep the estimate: a quote of today says nothing about the pool at the time of a past headline.
      </p>
    </section>
  );
}
