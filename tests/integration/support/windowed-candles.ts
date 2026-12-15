import { OHLCV_MAX_LIMIT } from "@/lib/coingecko/endpoints/ohlcv";
import { JUP_BACKTEST_POOL } from "./addresses";
import { type UpstreamHandler, jsonResponse } from "./fake-upstream";
import { recordedCandles } from "./recorded";

/** Row of Coingecko's `ohlcv_list`: the open and the close are the recorded ones, the tests read only those two. */
const candleRow = ({ time, open, close }: { time: number; open: string; close: string }) => [
  time,
  Number(open),
  Number(close),
  Number(close),
  Number(close),
  0,
];

/**
 * The recorded pool answers any window as Coingecko does: the `limit` newest candles at or before `before_timestamp`,
 * newest first. A test places its news anywhere in the recorded candles, which no recorded window request would match.
 */
export function windowedCandles(fixtures: UpstreamHandler): UpstreamHandler {
  return (call) => {
    const { pathname, searchParams } = call.url;
    const before = Number(searchParams.get("before_timestamp"));
    const limit = Number(searchParams.get("limit"));
    if (!pathname.endsWith(`/pools/${JUP_BACKTEST_POOL}/ohlcv/minute`) || !(before > 0) || limit >= OHLCV_MAX_LIMIT) {
      return fixtures(call);
    }
    const rows = recordedCandles()
      .filter((candle) => candle.time <= before)
      .slice(-limit)
      .reverse()
      .map(candleRow);
    return jsonResponse({ data: { attributes: { ohlcv_list: rows } } });
  };
}
