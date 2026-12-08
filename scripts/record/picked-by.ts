import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/report-requests";
import {
  LONG_TAIL_POOL_LIQUIDITY_USD,
  MAX_SWAPS,
  MIN_DEXES,
  MIN_LONG_TAIL_POOL_LIQUIDITY_USD,
  MIN_LONG_TAIL_SWAPS,
  MIN_POOL_LIQUIDITY_USD,
  MIN_SWAPS,
  MIN_TOKENS,
  POOL_RANK_SORT,
  POOL_TRADES_PERIOD,
  TOP_POOL_COUNT,
  TRENDING_POOL_COUNT,
  TRENDING_POOL_DURATION,
} from "./criteria";

// The manifest says how each item was picked. The text is built from the criteria the picker used,
// so it cannot drift from the code.

export function walletPickedBy(candidatesChecked: number, longTailSwaps: number): string {
  const longTail =
    longTailSwaps >= MIN_LONG_TAIL_SWAPS
      ? `${longTailSwaps} of its swaps are in a token outside the quote assets, in a pool below ${LONG_TAIL_POOL_LIQUIDITY_USD} USD of liquidity`
      : `none of its swaps is in a token outside the quote assets in a pool below ${LONG_TAIL_POOL_LIQUIDITY_USD} USD of liquidity (no candidate had one)`;
  return (
    `Traded in the ${POOL_TRADES_PERIOD} trades of the ${TOP_POOL_COUNT} top pools or of the ${TRENDING_POOL_COUNT} trending pools ` +
    `(${TRENDING_POOL_DURATION}, at least ${MIN_LONG_TAIL_POOL_LIQUIDITY_USD} USD of liquidity, both tokens listed); ` +
    `${candidatesChecked} candidate wallets checked, fewest sampled trades first. ` +
    `Picked with ${MIN_SWAPS} to ${MAX_SWAPS} swaps, ${MIN_TOKENS} tokens and ${MIN_DEXES} dexes in the last ${WALLET_WINDOW_DAYS} days; ${longTail}.`
  );
}

export function poolPickedBy(rank: number): string {
  return `Rank ${rank} of the network's pools by ${POOL_RANK_SORT} with at least ${MIN_POOL_LIQUIDITY_USD} USD of liquidity and both tokens listed on Coingecko.`;
}

export const SPOT_TOKEN_PICKED_BY =
  "Base token of a top pool that Coingecko links to a listed coin (coingecko_coin_id), used for the spot screen.";
export const SPOT_DEFAULT_TOKEN_PICKED_BY = "The token the spot screen opens with (DEFAULT_TOKEN_MINT).";
