import { queryRoute } from "@/lib/api/query-route";
import { fetchQuote } from "@/lib/jupiter/client";
import { errorResponse } from "@/lib/jupiter/http";
import { type QuoteAnswer, quoteProvenance } from "@/lib/jupiter/quote-answer";
import { quoteRequestSchema } from "@/lib/jupiter/requests";
import { getConfig } from "@/lib/config/config";
import { networkFeeEstimate } from "@/lib/swap/quote/fee-estimate";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return queryRoute(request, quoteRequestSchema, {
    read: async (query): Promise<QuoteAnswer> => {
      const quote = await fetchQuote(query);
      const readAt = new Date();
      return { quote, provenance: quoteProvenance(readAt), networkFee: await networkFeeEstimate(quote, getConfig()) };
    },
    onError: (error) => errorResponse(error),
  });
}
