import { ButtonLink } from "@/components/ui/button";
import { SourceChip } from "@/components/ui/source-chip";
import { explorerTxUrl, PROVIDERS } from "@/lib/links";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { rpcLimitedText } from "@/lib/report/view/source-notes";
import type { PricedRow } from "@/lib/report/view/row-types";
import { partialSummary } from "@/lib/report/view/partial";
import { poolSentence, verdictBasis, verdictHeadline, worstSwapSentence } from "@/lib/report/view/verdict";
import { shortAddress } from "@/lib/solana/tokens";
import { useCostTone } from "./cost-levels";
import { PartialChip } from "./partial-chip";

type VerdictBlockProps = {
  report: Pick<WalletReport, "totals" | "counts" | "window" | "tokenSymbols" | "provenance" | "rows" | "feesFilling">;
  mostExpensive: PricedRow | null;
};

/** What the wallet paid, where the cost came from, and the next step, before any table. */
export function VerdictBlock({ report, mostExpensive }: VerdictBlockProps) {
  const { totals, tokenSymbols, provenance } = report;
  const [topToken] = totals.byToken;
  const worst = worstSwapSentence(mostExpensive);
  const notPriced = report.counts.swaps - totals.overall.swaps;
  const partial = partialSummary(report);
  const tone = useCostTone();
  return (
    <section
      aria-labelledby="verdict-title"
      className="flex flex-col gap-3 rounded-card border border-app-hairline bg-app-card shadow-card p-4"
    >
      <h2
        id="verdict-title"
        className={`text-metric-xl md:text-display tabular-nums ${tone.rate(totals.overall.costBps)}`}
      >
        {verdictHeadline(totals.overall)}
      </h2>
      <p className="text-control text-app-muted tabular-nums">{verdictBasis(report)}</p>
      {partial !== null && <PartialChip summary={partial} filling={report.feesFilling} />}
      {notPriced > 0 && (
        <p className="text-control text-app-muted">
          {notPriced} {notPriced === 1 ? "swap is" : "swaps are"} not in this total. The list says why, and Details
          counts them.
        </p>
      )}
      <p className="text-control">{poolSentence(totals.byPool, tokenSymbols)}</p>
      {worst !== null && mostExpensive !== null && (
        <p className="text-control">
          {worst}{" "}
          <a
            href={explorerTxUrl(mostExpensive.swap.txSignature)}
            target="_blank"
            rel="noopener noreferrer"
            title={mostExpensive.swap.txSignature}
            aria-label={`${shortAddress(mostExpensive.swap.txSignature)}, open the transaction in the explorer (new tab)`}
            className="font-mono underline underline-offset-2"
          >
            {shortAddress(mostExpensive.swap.txSignature)}
          </a>
        </p>
      )}
      <p className="text-caption text-app-muted">
        Benchmark: arrival price, the pool&apos;s price in the minute before each swap. The cost includes the pool fee
        and your own price impact.
      </p>
      {topToken !== undefined && (
        <div>
          <ButtonLink variant="primary" href={`/swap?token=${encodeURIComponent(topToken.key)}`}>
            Swap {tokenSymbols[topToken.key] ?? shortAddress(topToken.key)} with the cost shown first
          </ButtonLink>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="Market prices and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={provenance.coingecko}
          detail="liquidity is today's value"
        />
        <SourceChip
          subject="Network fees"
          provider={{ name: "Solana" }}
          provenance={provenance.solana}
          detail={rpcLimitedText(totals.transactionsNetworkFeeRpcLimited)}
        />
      </div>
    </section>
  );
}
