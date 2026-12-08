import "server-only";
import { collectReadTime } from "@/lib/coingecko/read-time";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { Get } from "./read-market";

/** The time Coingecko sent each answer a backtest read: the oldest of all, and the one of the token's pools alone. */
export type ReadTimes = { oldest: Date | null; pools: Date | null };

/**
 * Wraps a Coingecko read so each answer's upstream time (the `Date` header the fetch cache keeps with it) is kept. The pool
 * liquidity comes from the pools answer alone, so its time is told apart from the older candles that came with it.
 */
export function timedGet(get: Get, poolsPath: string): { get: Get; times: () => ReadTimes } {
  const all: Date[] = [];
  let pools: Date | null = null;
  const timed: Get = async <T>(request: CoingeckoRequest, schema: Parameters<Get>[1]) => {
    const { value, upstreamReadAt } = await collectReadTime(() => get(request, schema));
    if (upstreamReadAt !== null) {
      all.push(upstreamReadAt);
      if (request.path === poolsPath) pools = upstreamReadAt;
    }
    return value as T;
  };
  return {
    get: timed,
    times: () => ({
      oldest: all.length === 0 ? null : new Date(Math.min(...all.map((time) => time.getTime()))),
      pools,
    }),
  };
}
