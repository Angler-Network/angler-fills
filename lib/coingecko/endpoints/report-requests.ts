import type { MinuteWindow } from "./ohlcv";
import { poolOhlcvRequest } from "./pool-ohlcv";
import type { CoingeckoRequest } from "../request";
import { tokenPoolsRequest } from "./token-pools";
import { walletTradesRequest } from "./wallet-trades";
import { MS_PER_DAY } from "@/lib/shared/time";

// The report reads these requests in demo mode and the fixture recorder writes them. Both must build them
// with the functions in this file, because the request decides the fixture file name.

const ISO_MINUTE_LENGTH = "YYYY-MM-DDTHH:MM".length;
const MAX_WALLET_WINDOW_DAYS = 30;
/** One day under the endpoint maximum avoids a boundary error. */
export const WALLET_WINDOW_DAYS = MAX_WALLET_WINDOW_DAYS - 1;
/** Documented range 1 to 300. */
const WALLET_TRADES_PER_PAGE = 100;

export type WalletWindow = { from: string; to: string };

export function walletWindow(now: Date): WalletWindow {
  const format = (date: Date) => date.toISOString().slice(0, ISO_MINUTE_LENGTH);
  return { from: format(new Date(now.getTime() - WALLET_WINDOW_DAYS * MS_PER_DAY)), to: format(now) };
}

export type ReportWalletTradesArgs = {
  address: string;
  window: WalletWindow;
  includeAnomalous: boolean;
  cursor?: string;
};

/** `include_anomalous` is sent only when true, because false is the API default. */
export function reportWalletTradesRequest(network: string, args: ReportWalletTradesArgs): CoingeckoRequest {
  return walletTradesRequest(network, {
    address: args.address,
    ...args.window,
    includeAnomalous: args.includeAnomalous || undefined,
    cursor: args.cursor,
    perPage: WALLET_TRADES_PER_PAGE,
  });
}

/**
 * Minute candles of one pool from one window (see `planMinuteWindows`). `token` is "base", "quote" or a token address:
 * the candles show that token's USD price whichever side of the pool it is on.
 */
export function poolCandlesRequest(
  network: string,
  pool: { poolAddress: string; token: string },
  window: MinuteWindow,
): CoingeckoRequest {
  return poolOhlcvRequest(network, {
    poolAddress: pool.poolAddress,
    timeframe: "minute",
    token: pool.token,
    ...window,
  });
}

/** The pools of the SOL token, from which the report picks the pool that prices the network fee. One page, default sort. */
export function solPoolsRequest(network: string, solMint: string): CoingeckoRequest {
  return tokenPoolsRequest(network, { tokenAddress: solMint });
}
