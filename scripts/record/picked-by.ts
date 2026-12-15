import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/endpoints/report-requests";
import {
  LONG_TAIL_POOL_LIQUIDITY_USD,
  MAJORS_MAX_SAMPLED,
  MAJORS_MAX_SWAPS,
  MAJORS_MIN_DAYS,
  MAJORS_MIN_SAMPLED,
  MAJORS_MIN_SHARE,
  MAJORS_MIN_SWAPS,
  MAJORS_POOL_LIQUIDITY_USD,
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

export function majorsPickedBy(candidatesChecked: number): string {
  return (
    `Traded in the ${POOL_TRADES_PERIOD} trades of the ${TOP_POOL_COUNT} top or ${TRENDING_POOL_COUNT} trending pools; ` +
    `${candidatesChecked} candidate wallets checked, those seen ${MAJORS_MIN_SAMPLED} to ${MAJORS_MAX_SAMPLED} times in the sample first, most seen first. Picked with ${MAJORS_MIN_SWAPS} to ${MAJORS_MAX_SWAPS} swaps ` +
    `on at least ${MAJORS_MIN_DAYS} days in the last ${WALLET_WINDOW_DAYS} days, at least ${Number(MAJORS_MIN_SHARE) * 100}% of them in a pool of at least ${MAJORS_POOL_LIQUIDITY_USD} USD of liquidity.`
  );
}

export function highFrequencyPickedBy(candidatesChecked: number, swaps: number, reportMaxTrades: number): string {
  return (
    `Traded in the ${POOL_TRADES_PERIOD} trades of the ${TOP_POOL_COUNT} top or ${TRENDING_POOL_COUNT} trending pools; ` +
    `${candidatesChecked} candidate wallets checked, busiest sampled wallet first. Picked with ${swaps} swaps in the last ` +
    `${WALLET_WINDOW_DAYS} days, at least the ${reportMaxTrades} a report reads.`
  );
}
