import { queryRoute } from "@/lib/api/query-route";
import { errorResponse } from "@/lib/coingecko/http";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { type PoolView, poolsQuerySchema } from "@/lib/spot/api";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, poolsQuerySchema, {
    invalid: "Invalid token address.",
    read: ({ token }): Promise<PoolView[]> => tokenPools({ tokenAddress: token }),
    onError: errorResponse,
  });
}
