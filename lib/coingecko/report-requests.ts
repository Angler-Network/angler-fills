import { minuteWindowAround } from "./ohlcv";
import { poolRequest } from "./pool-details";
import { poolOhlcvRequest } from "./pool-ohlcv";
import type { CoingeckoRequest } from "./request";
import { tokenOhlcvRequest } from "./token-ohlcv";
import { walletTradesRequest } from "./wallet-trades";

// The report reads these requests in demo mode and the fixture recorder writes them. Both must build them
// with the functions in this file, because the request decides the fixture file name.

const MS_PER_DAY = 86_400_000;
const ISO_MINUTE_LENGTH = "YYYY-MM-DDTHH:MM".length;
const MAX_WALLET_WINDOW_DAYS = 30;
/** One day under the endpoint maximum avoids a boundary error. */
export const WALLET_WINDOW_DAYS = MAX_WALLET_WINDOW_DAYS - 1;
/** Documented range 1 to 300. */
export const WALLET_TRADES_PER_PAGE = 100;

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

export type SwapMarketRequests = {
  pool: CoingeckoRequest;
  baseCandles: CoingeckoRequest;
  quoteCandles: CoingeckoRequest;
  solCandles: CoingeckoRequest;
};

/** Pool liquidity, the minute candles of both sides, and the SOL candles for the network fee. */
export function swapMarketRequests(
  network: string,
  swap: { poolAddress: string; timestamp: number },
  options: { gapMinutes: number; solMint: string },
): SwapMarketRequests {
  const window = minuteWindowAround(swap.timestamp, options.gapMinutes);
  const candles = (token: "base" | "quote") =>
    poolOhlcvRequest(network, { poolAddress: swap.poolAddress, timeframe: "minute", token, ...window });
  return {
    pool: poolRequest(network, swap.poolAddress),
    baseCandles: candles("base"),
    quoteCandles: candles("quote"),
    solCandles: tokenOhlcvRequest(network, { tokenAddress: options.solMint, timeframe: "minute", ...window }),
  };
}
