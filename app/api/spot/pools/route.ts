import { queryRoute } from "@/lib/api/query-route";
import { errorResponse } from "@/lib/coingecko/http";
import { poolsQuerySchema } from "@/lib/spot/api";
import { readTokenPools } from "@/lib/spot/read";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, poolsQuerySchema, {
    invalid: "Invalid token address.",
    read: ({ token }) => readTokenPools(token),
    onError: errorResponse,
  });
}
