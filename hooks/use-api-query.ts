"use client";

import { useCallback, useEffect, useState } from "react";
import type { z } from "zod";
import { type ErrorReader, getApiJson } from "@/lib/api/read-json";

export type QueryState<T> =
  | { status: "idle" }
  | { status: "loading" }
  /** `receivedAt` is the browser time (ms) the answer arrived; `refreshing` says that this answer is the last good one and a newer one is being read. */
  | { status: "ready"; data: T; receivedAt: number; refreshing?: true }
  /** `retry` asks again for the same url. */
  | { status: "error"; message: string; retry?: () => void };

type Settled<T> = {
  key: string;
  state: { status: "ready"; data: T; receivedAt: number } | { status: "error"; message: string };
};

const REQUEST_FAILED = "Could not load market data.";
const RESPONSE_UNREADABLE = "Market data came back in a format this app does not understand.";

/**
 * GETs one of our own /api routes and validates the answer. `null` means there is nothing to ask yet. A new `attempt`
 * asks again for the same url.
 */
export function useApiQuery<T>(
  url: string | null,
  schema: z.ZodType<T>,
  attempt = 0,
  readError?: ErrorReader,
): QueryState<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const [retries, setRetries] = useState(0);
  const key = `${attempt} ${retries} ${url}`;
  const retry = useCallback(() => setRetries((count) => count + 1), []);

  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();
    getApiJson(url, schema, controller.signal, {
      failed: REQUEST_FAILED,
      unreadable: RESPONSE_UNREADABLE,
      ...(readError && { readError }),
    })
      .then((data) => setSettled({ key, state: { status: "ready", data, receivedAt: Date.now() } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : REQUEST_FAILED;
        setSettled({ key, state: { status: "error", message } });
      });
    return () => controller.abort();
  }, [url, schema, key, readError]);

  if (url === null) return { status: "idle" };
  if (settled?.key !== key) return { status: "loading" };
  return settled.state.status === "error" ? { ...settled.state, retry } : settled.state;
}
