import type { NextRequest } from "next/server";
import { json } from "@/lib/api/json";
import { errorResponse } from "@/lib/coingecko/http";
import { searchPools } from "@/lib/coingecko/search-pools";
import { type PoolView, searchQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = searchQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ error: "Invalid search." }, 400);
  try {
    const pools: PoolView[] = await searchPools({ query: parsed.data.q });
    return json(pools);
  } catch (error) {
    return errorResponse(error);
  }
}
