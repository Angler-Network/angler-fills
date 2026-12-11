import { Button } from "@/components/ui/button";
import { IMPORTANCE_MIN, type Rule } from "@/lib/headline/types";

const LOWER_BY = 10;
const TOKEN_FIELD = "#rule-token-search";

type TooFewTradesProps = {
  taken: number;
  minTrades: number;
  rule: Rule;
  onLower: (minImportance: number) => void;
};

/** In place of the PnL and hit-rate tiles: a figure on so few trades says nothing, so the page offers two ways to a sample. */
export function TooFewTrades({ taken, minTrades, rule, onLower }: TooFewTradesProps) {
  const lower = Math.max(IMPORTANCE_MIN, rule.minImportance - LOWER_BY);
  return (
    <div role="status" className="flex flex-col items-start gap-3">
      <p className="text-body text-app-ink">
        Too few trades to judge (n = {taken}). The result needs at least {minTrades}.
      </p>
      <div className="flex flex-wrap gap-2">
        {lower < rule.minImportance && (
          <Button type="button" variant="primary" onClick={() => onLower(lower)}>
            Lower the importance to {lower}
          </Button>
        )}
        <a
          href={TOKEN_FIELD}
          className="inline-flex items-center rounded-control bg-app-chip px-3 py-2 text-body text-app-ink"
        >
          Pick a token with more news
        </a>
      </div>
    </div>
  );
}
