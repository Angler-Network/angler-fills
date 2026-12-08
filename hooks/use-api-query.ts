"use client";

import { useEffect, useState } from "react";
import type { z } from "zod";
import { readApiJson } from "@/lib/api/read-json";

export type QueryState<T> =
  { status: "idle" } | { status: "loading" } | { status: "ready"; data: T } | { status: "error"; message: string };

type Settled<T> = { key: string; state: { status: "ready"; data: T } | { status: "error"; message: string } };

const REQUEST_FAILED = "Could not load market data.";
const RESPONSE_UNREADABLE = "Market data came back in a format this app does not understand.";

/**
 * GETs one of our own /api routes and validates the answer. `null` means there is nothing to ask yet. A new `attempt`
 * asks again for the same url.
 */
export function useApiQuery<T>(url: string | null, schema: z.ZodType<T>, attempt = 0): QueryState<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const key = `${attempt} ${url}`;

  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => readApiJson(response, REQUEST_FAILED))
      .then((body) => {
        const parsed = schema.safeParse(body);
        if (!parsed.success) throw new Error(RESPONSE_UNREADABLE);
        setSettled({ key, state: { status: "ready", data: parsed.data } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : REQUEST_FAILED;
        setSettled({ key, state: { status: "error", message } });
      });
    return () => controller.abort();
  }, [url, schema, key]);

  if (url === null) return { status: "idle" };
  if (settled?.key !== key) return { status: "loading" };
  return settled.state;
}
