import { queryRoute } from "@/lib/api/query-route";
import { errorResponse } from "@/lib/coingecko/http";
import { searchPools } from "@/lib/coingecko/search-pools";
import { type PoolView, searchQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, searchQuerySchema, {
    invalid: "Invalid search.",
    read: ({ q }): Promise<PoolView[]> => searchPools({ query: q }),
    onError: errorResponse,
  });
}
