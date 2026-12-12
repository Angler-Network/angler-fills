import { queryRoute } from "@/lib/api/query-route";
import { fetchQuote } from "@/lib/jupiter/client";
import { errorResponse } from "@/lib/jupiter/http";
import { type QuoteAnswer, quoteProvenance } from "@/lib/jupiter/quote-answer";
import { quoteRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, quoteRequestSchema, {
    read: async (query): Promise<QuoteAnswer> => {
      const quote = await fetchQuote(query);
      return { quote, provenance: quoteProvenance(new Date()) };
    },
    onError: errorResponse,
  });
}
