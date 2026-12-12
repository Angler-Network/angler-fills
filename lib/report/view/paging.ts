/** Rows of the swap table shown at first, and added by each "show more". A busy wallet has hundreds of swaps. */
export const SWAP_PAGE_SIZE = 20;

/** Transactions listed at first in the swap list, one line each: a wallet of a month fits without a click. */
export const SWAP_LINES_PAGE_SIZE = 50;

/** Tokens listed in "Cost by token" before "show all". */
export const TOP_TOKENS = 10;

type Pageable = { status: string };

/**
 * The rows of one page: the first `shown` priced rows, then the first `shownUnpriced` rows without a priced cost. Those
 * sort last, so one cut of the whole list would hide exactly the rows that have no figure: each group has its own cut,
 * its own count of hidden rows, and its own button. `unpricedFrom` is where the second group starts in `visible`.
 */
export function pageSwapRows<T extends Pageable>(rows: readonly T[], shown: number, shownUnpriced: number) {
  const priced = rows.filter((row) => row.status === "priced");
  const unpriced = rows.filter((row) => row.status !== "priced");
  return {
    visible: [...priced.slice(0, shown), ...unpriced.slice(0, shownUnpriced)],
    pricedCount: priced.length,
    unpricedCount: unpriced.length,
    hidden: Math.max(0, priced.length - shown),
    hiddenUnpriced: Math.max(0, unpriced.length - shownUnpriced),
    unpricedFrom: Math.min(shown, priced.length),
  };
}
