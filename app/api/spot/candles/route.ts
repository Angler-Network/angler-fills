import { queryRoute } from "@/lib/api/query-route";
import { errorResponse, NOT_FOUND_TEXT } from "@/lib/coingecko/http";
import { getPoolOhlcv } from "@/lib/coingecko/pool-ohlcv";
import { candlesQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, candlesQuerySchema, {
    invalid: "Invalid candle request.",
    read: async ({ pool: poolAddress, timeframe, token }) =>
      (await getPoolOhlcv({ poolAddress, timeframe, token })).candles,
    onError: (error) => errorResponse(error, NOT_FOUND_TEXT.candles),
  });
}
