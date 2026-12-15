import { z } from "zod";
import { type Provenance, provenanceSchema } from "@/lib/shared/provenance";
import { networkFeeEstimateSchema } from "@/lib/swap/quote/fee-estimate-schema";
import { quoteSchema } from "./schema";

/**
 * What our GET /api/swap/quote answers: the Jupiter quote as received (it goes back to Jupiter's /swap unchanged, so
 * nothing is added inside it), where and when the server read it, and the network fee its swap is expected to pay
 * (`networkFeeEstimate`). Quotes are live in demo mode too.
 */
export const quoteAnswerSchema = z.object({
  quote: quoteSchema,
  provenance: provenanceSchema,
  networkFee: networkFeeEstimateSchema,
});

export type QuoteAnswer = z.infer<typeof quoteAnswerSchema>;

/** Where and when a quote was read: `readAt` is taken when the answer arrives; an identical request within `QUOTE_SHARE_SECONDS` shares Jupiter's answer. */
export function quoteProvenance(readAt: Date): Provenance {
  return {
    source: "swap API /quote",
    endpoint: "/swap/v1/quote",
    readAt: readAt.toISOString(),
    mode: "live",
    cacheSeconds: null,
  };
}
