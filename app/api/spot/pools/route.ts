import type { NextRequest } from "next/server";
import { json } from "@/lib/api/json";
import { errorResponse } from "@/lib/coingecko/http";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import { type PoolView, poolsQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = poolsQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ error: "Invalid token address." }, HTTP_BAD_REQUEST);
  try {
    const pools: PoolView[] = await tokenPools({ tokenAddress: parsed.data.token });
    return json(pools);
  } catch (error) {
    return errorResponse(error);
  }
}
