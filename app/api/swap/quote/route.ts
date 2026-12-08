import { queryRoute } from "@/lib/api/query-route";
import { fetchQuote } from "@/lib/jupiter/client";
import { errorResponse } from "@/lib/jupiter/http";
import { quoteRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, quoteRequestSchema, {
    invalid: "Invalid quote request.",
    read: fetchQuote,
    onError: errorResponse,
  });
}
