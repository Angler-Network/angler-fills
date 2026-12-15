"use client";

import type { ArmNews } from "@/lib/headline/arm/api";
import { type OrderTimeline, orderTimelineSchema, orderTimelineUrl } from "@/lib/headline/timeline/order-api";
import type { Side } from "@/lib/headline/types";
import { type QueryState, useApiQuery } from "../use-api-query";
import type { SubmitState } from "../swap/use-swap-submit";

export type OrderMoments = { token: string; side: Side; item: ArmNews; matchedAtMs: number; sign: SubmitState };

/** The timeline of a trigger, read again when the swap was sent: its signature then gives the time it landed. */
export function useOrderTimeline({ token, side, item, matchedAtMs, sign }: OrderMoments): QueryState<OrderTimeline> {
  const sent = sign.status === "sent" ? sign : null;
  const url = orderTimelineUrl({
    token,
    side,
    published: String(Date.parse(item.publishedAt)),
    received: String(Date.parse(item.ingestedAt)),
    matched: String(matchedAtMs),
    sent: sent?.sentAtMs == null ? undefined : String(sent.sentAtMs),
    signature: sent?.signature,
  });
  return useApiQuery(url, orderTimelineSchema);
}
