import { JsonLink } from "@/components/ui/json-link";
import { SourceChip } from "@/components/ui/source-chip";
import { backtestUrl, type BacktestResponse } from "@/lib/headline/schema/api";
import { PROVIDERS } from "@/lib/shared/links";
import { RuleLockLine } from "./rule-lock-line";

type BacktestProvenanceProps = {
  response: BacktestResponse;
};

/**
 * Where every figure of the result comes from and when it was read, once, above the totals and the trades. The totals
 * are computed here from these two reads; the cost is an estimate, not a fill.
 */
export function BacktestProvenance({ response }: BacktestProvenanceProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-app-hairline bg-app-card shadow-card p-4">
      <SourceChip
        subject="Prices, pool and liquidity"
        provider={PROVIDERS.coingecko}
        provenance={response.provenance}
        detail="liquidity is today's value"
      />
      <SourceChip subject="News" provider={PROVIDERS.angler} provenance={response.newsProvenance} />
      <JsonLink href={backtestUrl(response.result.rule)} subject="backtest" />
      <p className="w-full text-caption text-app-faint">
        The totals below are computed by this app from these two reads. The cost is an estimate, not a fill.
      </p>
      <div className="w-full">
        <RuleLockLine lock={response.lock} />
      </div>
    </div>
  );
}
