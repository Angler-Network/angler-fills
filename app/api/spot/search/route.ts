import type { NextRequest } from "next/server";
import { json } from "@/lib/api/json";
import { errorResponse } from "@/lib/coingecko/http";
import { searchPools } from "@/lib/coingecko/search-pools";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import { type PoolView, searchQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = searchQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ error: "Invalid search." }, HTTP_BAD_REQUEST);
  try {
    const pools: PoolView[] = await searchPools({ query: parsed.data.q });
    return json(pools);
  } catch (error) {
    return errorResponse(error);
  }
}
