import { Badge } from "@/components/ui/badge";
import type { PreTrade } from "@/hooks/swap/use-pre-trade";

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
        <Badge tone="good">Cost known</Badge>
      ) : (
        <Badge
          tone="warn"
          title="The reference quote could not be read, or the token sold has no price to size it: the cost cannot be measured."
        >
          Cost unknown
        </Badge>
      )}
      {liquidity !== null &&
        (liquidity.flagged === true ? (
          <Badge tone="bad" title="This trade is a large share of the pool: expect a worse fill.">
            Thin pool
          </Badge>
        ) : liquidity.flagged === false ? (
          <Badge tone="good">Pool not thin</Badge>
        ) : (
          <Badge tone="neutral" title="Coingecko gives no liquidity for the pool.">
            Liquidity unknown
          </Badge>
        ))}
    </div>
  );
}
