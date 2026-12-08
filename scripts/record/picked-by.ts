import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/report-requests";
import {
  MAX_SWAPS,
  MIN_DEXES,
  MIN_POOL_LIQUIDITY_USD,
  MIN_SWAPS,
  MIN_TOKENS,
  POOL_RANK_SORT,
  POOL_TRADES_PERIOD,
  TOP_POOL_COUNT,
} from "./criteria";

// The manifest says how each item was picked. The text is built from the criteria the picker used,
// so it cannot drift from the code.

export function walletPickedBy(candidatesChecked: number): string {
  return (
    `Traded in several of the ${TOP_POOL_COUNT} top pools' ${POOL_TRADES_PERIOD} trades; ${candidatesChecked} candidate wallets checked, ` +
    `first one with ${MIN_SWAPS} to ${MAX_SWAPS} swaps, ${MIN_TOKENS} tokens and ${MIN_DEXES} dexes in the last ${WALLET_WINDOW_DAYS} days.`
  );
}

export function poolPickedBy(rank: number): string {
  return `Rank ${rank} of the network's pools by ${POOL_RANK_SORT} with at least ${MIN_POOL_LIQUIDITY_USD} USD of liquidity and both tokens listed on Coingecko.`;
}

export const SPOT_TOKEN_PICKED_BY =
  "Base token of a top pool that Coingecko links to a listed coin (coingecko_coin_id), used for the spot screen.";
export const SPOT_DEFAULT_TOKEN_PICKED_BY = "The token the spot screen opens with (DEFAULT_TOKEN_MINT).";
