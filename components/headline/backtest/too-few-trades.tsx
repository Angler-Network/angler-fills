import { Button } from "@/components/ui/button";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { tooFewTradesPlan } from "@/lib/headline/view/backtest/news/too-few";
import type { Rule, RulePatch } from "@/lib/headline/types";

const TOKEN_FIELD = "#rule-token-search";

type TooFewTradesProps = {
  totals: BacktestResponse["result"]["totals"];
  minTrades: number;
  rule: Rule;
  /** The lowest minimum importance the page can run: the recorded one in demo mode, 0 live. */
  lowestMinImportance: number;
  /** The highest estimated cost among the blocked trades, in bps. */
  costToClear: string | null;
  onChange: (patch: RulePatch) => void;
};

/** In place of the PnL and hit-rate tiles: a figure on so few trades says nothing. Says what cost the trades and offers the change that helps. */
export function TooFewTrades({
  totals,
  minTrades,
  rule,
  lowestMinImportance,
  costToClear,
  onChange,
}: TooFewTradesProps) {
  const plan = tooFewTradesPlan({ totals, rule, lowestMinImportance, costToClear });
  return (
    <div role="status" className="flex flex-col items-start gap-3">
      <p className="text-control text-app-ink">
        Too few trades to tell (n = {totals.taken}). The result needs at least {minTrades}.
      </p>
      {plan.reasons.map((reason) => (
        <p key={reason} className="text-caption text-app-muted">
          {reason}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        {plan.actions.map((action) => (
          <Button key={action.label} type="button" variant="primary" onClick={() => onChange(action.patch)}>
            {action.label}
          </Button>
        ))}
        <a
          href={TOKEN_FIELD}
          className="inline-flex items-center rounded-control bg-app-chip px-3 py-2 text-control text-app-ink"
        >
          Pick a token with more news
        </a>
      </div>
    </div>
  );
}
