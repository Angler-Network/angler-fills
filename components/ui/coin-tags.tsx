import { Badge } from "./badge";

/** More coin tags than this on one headline are folded into "+n". */
const COIN_TAGS_SHOWN = 5;

type CoinTagsProps = {
  coins: readonly string[];
  /** Classes of the row: its margin above. */
  className: string;
  /** Classes of the "+n" of folded tags. */
  foldClassName: string;
};

/** The coins Angler tagged a headline with, each once, the first few as badges and the rest as "+n". */
export function CoinTags({ coins, className, foldClassName }: CoinTagsProps) {
  const distinct = [...new Set(coins)];
  const shown = distinct.slice(0, COIN_TAGS_SHOWN);
  const folded = distinct.length - shown.length;
  return (
    <span className={`${className} flex flex-wrap items-center gap-1`} aria-label="Coins in the headline">
      {shown.map((coin) => (
        <Badge key={coin} tone="neutral">
          {coin}
        </Badge>
      ))}
      {folded > 0 && <span className={foldClassName}>+{folded}</span>}
    </span>
  );
}
