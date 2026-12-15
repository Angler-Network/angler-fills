import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { provenanceSchema } from "@/lib/shared/provenance";
import { timelineStepSchema } from "./schema";

// Query and answer of our own /api/headline/timeline route. The server builds the answer, the browser parses it with the same schema.

const TIMELINE_PATH = "/api/headline/timeline";

const epochMs = z
  .string()
  .regex(/^\d{13}$/, "epoch milliseconds")
  .transform(Number);

/** The moments the browser and the news recorded, epoch milliseconds. A moment that was not recorded is left out. */
export const orderTimelineQuerySchema = z.object({
  token: solanaAddress.describe("Mint address of the Solana token the order traded."),
  side: z.enum(["buy", "sell"]).describe("Direction of the order: the move is measured in its favour."),
  published: epochMs.describe("When the publisher posted the headline, epoch milliseconds (13 digits)."),
  received: epochMs.describe("When Angler received the headline (`ingestedAt`), epoch milliseconds."),
  matched: epochMs.optional().describe("When the armed tab matched the headline to the rule, epoch milliseconds."),
  sent: epochMs.optional().describe("When the signed swap was sent, epoch milliseconds."),
  /** The signature of the swap: the server reads the time it landed from the chain. */
  signature: z
    .string()
    .regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/, "a transaction signature")
    .optional()
    .describe("Signature of the swap: the server reads the time it landed from the chain."),
});

export type OrderTimelineQuery = z.input<typeof orderTimelineQuerySchema>;

export const orderTimelineSchema = z.object({
  steps: z.array(timelineStepSchema),
  /** The pool whose minute candles price the moments. Null when the token has none. */
  pool: z.object({ address: z.string(), name: z.string() }).nullable(),
  provenance: provenanceSchema,
});

export type OrderTimeline = z.infer<typeof orderTimelineSchema>;

export function orderTimelineUrl(query: OrderTimelineQuery): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value !== undefined) params.set(name, String(value));
  return `${TIMELINE_PATH}?${params}`;
}
