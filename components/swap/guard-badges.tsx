import { Badge } from "@/components/ui/badge";
import type { PreTrade } from "@/hooks/use-pre-trade";

type GuardBadgesProps = {
  cost: PreTrade["cost"];
  liquidity: PreTrade["liquidity"];
};

/** The result of the checks below in two words each: is the cost priced, is the trade thin against the pool. */
export function GuardBadges({ cost, liquidity }: GuardBadgesProps) {
  if (cost === null) return null;
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Pre-trade checks">
      {cost.status === "priced" ? (
        <Badge tone="neutral">Cost priced</Badge>
      ) : (
        <Badge tone="warn" title="Coingecko has no price for one of the tokens, so the cost in USD cannot be computed.">
          Cost not priced
        </Badge>
      )}
      {liquidity !== null &&
        (liquidity.flagged === true ? (
          <Badge tone="warn" title="This trade is a large share of the pool: expect a worse fill.">
            Thin pool
          </Badge>
        ) : liquidity.flagged === false ? (
          <Badge tone="neutral">Pool not thin</Badge>
        ) : (
          <Badge tone="neutral" title="Coingecko gives no liquidity for the pool.">
            Liquidity unknown
          </Badge>
        ))}
    </div>
  );
}
