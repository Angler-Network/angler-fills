import { queryRoute } from "@/lib/api/query-route";
import { errorResponse, NOT_FOUND_TEXT } from "@/lib/coingecko/http";
import { candlesQuerySchema } from "@/lib/spot/api";
import { readCandles } from "@/lib/spot/read";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, candlesQuerySchema, {
    invalid: "Invalid candle request.",
    read: ({ pool: poolAddress, timeframe, token }) => readCandles({ poolAddress, timeframe, token }),
    onError: (error) => errorResponse(error, NOT_FOUND_TEXT.candles),
  });
}
