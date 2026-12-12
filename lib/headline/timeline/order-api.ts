import { z } from "zod";
import { solanaAddress } from "@/lib/address-list";
import { provenanceSchema } from "@/lib/provenance";
import { timelineStepSchema } from "./schema";

// Query and answer of our own /api/headline/timeline route. The server builds the answer, the browser parses it with the same schema.

const TIMELINE_PATH = "/api/headline/timeline";

const epochMs = z
  .string()
  .regex(/^\d{13}$/, "epoch milliseconds")
  .transform(Number);

/** The moments the browser and the news recorded, epoch milliseconds. A moment that was not recorded is left out. */
export const orderTimelineQuerySchema = z.object({
  token: solanaAddress,
  side: z.enum(["buy", "sell"]),
  published: epochMs,
  received: epochMs,
  matched: epochMs.optional(),
  sent: epochMs.optional(),
  /** The signature of the swap: the server reads the time it landed from the chain. */
  signature: z
    .string()
    .regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/, "a transaction signature")
    .optional(),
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
