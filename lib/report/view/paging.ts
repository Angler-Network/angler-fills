/** Rows of the swap table shown at first, and added by each "show more". A busy wallet has hundreds of swaps. */
export const SWAP_PAGE_SIZE = 20;

/** Tokens listed in "Cost by token" before "show all". */
export const TOP_TOKENS = 10;

type Pageable = { status: string };

/**
 * The rows of one page: the first `shown` priced rows, then every row without a priced cost. Those sort last, so
 * cutting the list at `shown` would hide exactly the rows that have no figure. `hidden` counts the priced rows not shown.
 */
export function pageSwapRows<T extends Pageable>(rows: readonly T[], shown: number) {
  const priced = rows.filter((row) => row.status === "priced");
  const unpriced = rows.filter((row) => row.status !== "priced");
  return {
    visible: [...priced.slice(0, shown), ...unpriced],
    pricedCount: priced.length,
    unpricedCount: unpriced.length,
    hidden: Math.max(0, priced.length - shown),
    /** Where the rows without a priced cost start in `visible`. */
    unpricedFrom: Math.min(shown, priced.length),
  };
}
