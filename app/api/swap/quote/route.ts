import { queryRoute } from "@/lib/api/query-route";
import { fetchQuote } from "@/lib/jupiter/client";
import { errorResponse } from "@/lib/jupiter/http";
import type { QuoteAnswer } from "@/lib/jupiter/quote-answer";
import { quoteRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

const SOURCE = { source: "swap API /quote", endpoint: "/swap/v1/quote" } as const;

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, quoteRequestSchema, {
    invalid: "Invalid quote request.",
    read: async (query): Promise<QuoteAnswer> => {
      const quote = await fetchQuote(query);
      // The read time is taken when the answer arrives. Quotes are never cached, and are live in demo mode too.
      return { quote, provenance: { ...SOURCE, readAt: new Date().toISOString(), mode: "live", cacheSeconds: null } };
    },
    onError: errorResponse,
  });
}
