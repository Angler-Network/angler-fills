import type { NextRequest } from "next/server";
import { json } from "@/lib/api/json";
import { errorResponse } from "@/lib/coingecko/http";
import { getPoolOhlcv } from "@/lib/coingecko/pool-ohlcv";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import { candlesQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = candlesQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ error: "Invalid candle request." }, HTTP_BAD_REQUEST);
  try {
    const { pool: poolAddress, timeframe, token } = parsed.data;
    const { candles } = await getPoolOhlcv({ poolAddress, timeframe, token });
    return json(candles);
  } catch (error) {
    return errorResponse(error);
  }
}
