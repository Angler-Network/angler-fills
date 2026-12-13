import { SourceChip } from "@/components/ui/source-chip";
import { formatRateParts, formatUsdWhole } from "@/lib/format";
import type { BacktestResponse } from "@/lib/headline/api";
import { BPS_SCALE, parseDecimal } from "@/lib/money";
import type { QuoteCheck } from "@/lib/headline/quote-check-schema";
import {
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

/** A share of the size (0.002) in bps (20). */
const roundTripBps = (share: string) => parseDecimal(share).times(BPS_SCALE).toString();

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
            {quote.roundTrip === null ? (
              <>
                {quotedSwapText(check, symbol)} through Jupiter now costs <Rate bps={quote.costBps} /> one way, fees
                included.
              </>
            ) : (
              <>
                {quotedSwapText(check, symbol)} through Jupiter and selling it straight back loses{" "}
                <Rate bps={roundTripBps(quote.roundTrip.lossShare)} />: <Rate bps={tradeCostPerSwapBps(quote)} /> a swap
                with the network fee.
              </>
            )}{" "}
            Every trade pays this on its entry and its exit, and the cost limit is checked against it.
          </p>
          {quote.roundTrip !== null && (
            <p className="text-control text-app-muted">
              Against Coingecko&apos;s price in {quote.pricePool.name}, the first swap alone costs{" "}
              <Rate bps={quote.costBps} />.
            </p>
          )}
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
