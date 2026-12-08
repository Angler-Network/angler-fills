"use client";

import { useEffect, useState } from "react";
import type { z } from "zod";
import { readApiJson } from "@/lib/api/read-json";

export type QueryState<T> =
  { status: "idle" } | { status: "loading" } | { status: "ready"; data: T } | { status: "error"; message: string };

type Settled<T> = { url: string; state: { status: "ready"; data: T } | { status: "error"; message: string } };

const REQUEST_FAILED = "Could not load market data.";
const RESPONSE_UNREADABLE = "Market data came back in a format this app does not understand.";

/** GETs one of our own /api routes and validates the answer. `null` means there is nothing to ask yet. */
export function useApiQuery<T>(url: string | null, schema: z.ZodType<T>): QueryState<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => readApiJson(response, REQUEST_FAILED))
      .then((body) => {
        const parsed = schema.safeParse(body);
        if (!parsed.success) throw new Error(RESPONSE_UNREADABLE);
        setSettled({ url, state: { status: "ready", data: parsed.data } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : REQUEST_FAILED;
        setSettled({ url, state: { status: "error", message } });
      });
    return () => controller.abort();
  }, [url, schema]);

  if (url === null) return { status: "idle" };
  if (settled?.url !== url) return { status: "loading" };
  return settled.state;
}
