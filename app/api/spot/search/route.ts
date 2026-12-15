import { queryRoute } from "@/lib/api/query-route";
import { errorResponse } from "@/lib/coingecko/http";
import { searchQuerySchema } from "@/lib/spot/api";
import { readSearch } from "@/lib/spot/read";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, searchQuerySchema, {
    read: ({ q }) => readSearch(q),
    onError: (error) => errorResponse(error),
  });
}
