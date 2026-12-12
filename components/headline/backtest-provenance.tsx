import { SourceLine } from "@/components/ui/source-line";
import type { BacktestResponse } from "@/lib/headline/api";
import { PROVIDERS } from "@/lib/links";

type BacktestProvenanceProps = {
  response: BacktestResponse;
};

/**
 * Where every figure of the result comes from and when it was read, once, above the totals and the trades. The totals
 * are computed here from these two reads; the cost is an estimate, not a fill.
 */
export function BacktestProvenance({ response }: BacktestProvenanceProps) {
  return (
    <div className="flex flex-col gap-0.5 rounded-card bg-app-card p-4">
      <SourceLine
        subject="Prices, pool and liquidity"
        provider={PROVIDERS.coingecko}
        provenance={response.provenance}
        detail="liquidity is today's value"
      />
      <SourceLine subject="News" provider={PROVIDERS.angler} provenance={response.newsProvenance} />
      <p className="text-caption text-app-faint">
        The totals below are computed by this app from these two reads. The cost is an estimate, not a fill.
      </p>
    </div>
  );
}
