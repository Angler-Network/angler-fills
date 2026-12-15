"use client";

import { type Gauge, gaugeSchema, gaugeUrl } from "@/lib/gauge/api";
import { type QueryState, useApiQuery } from "../use-api-query";

/** The "Am I late?" gauge of a token. `null` means there is nothing to ask. */
export function useGauge(tokenMint: string | null): QueryState<Gauge> {
  return useApiQuery(tokenMint === null ? null : gaugeUrl(tokenMint), gaugeSchema);
}
