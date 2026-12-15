import { orderTimelineQuerySchema } from "@/lib/headline/timeline/order-api";
import { readOrderTimeline } from "@/lib/headline/timeline/read-order-timeline";
import { pretradeResponse } from "@/lib/api/pretrade-route";

export const dynamic = "force-dynamic";

/** The moments of one triggered order, from the headline to the block it landed in, each with the pool's price then. */
export function GET(request: Request): Promise<Response> {
  return pretradeResponse(request, orderTimelineQuerySchema, (query) => readOrderTimeline(query));
}
