import { Badge } from "./badge";

type ListedMarkProps = {
  /** Coingecko links the token to a listed coin. */
  listed: boolean;
};

/** Tells the real token from a copy at a glance: a green check on a listed coin, a warning on one that is not. */
export function ListedMark({ listed }: ListedMarkProps) {
  return listed ? (
    <Badge tone="good" title="Coingecko links this token to a coin it lists.">
      Listed on CoinGecko
    </Badge>
  ) : (
    <Badge tone="warn" title="Coingecko links this token to no listed coin: it can be a copy of a listed one.">
      Not a listed coin
    </Badge>
  );
}
