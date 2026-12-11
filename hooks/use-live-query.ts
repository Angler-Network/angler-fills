"use client";

import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { Provenance } from "@/lib/provenance";
import { type QueryState, useApiQuery } from "./use-api-query";
import { useRefreshTick } from "./use-refresh-tick";
import { MS_PER_SECOND } from "@/lib/time";

/** A first read that fails is tried once more after this long. The reader can press the button sooner. */
const AUTO_RETRY_SECONDS = 10;

/** The share of the cache time after which a live read is asked for again: the page never shows an answer older than 1.5 cache times. */
const REFRESH_SHARE_OF_CACHE = 0.5;

/**
 * `useApiQuery` for an answer with provenance, read again while the tab is visible: every half cache time the server
 * reports, and when the tab gets focus after that. The last good answer stays on screen while the next one loads, and
 * when a refresh fails; its age then shows in the source line and the Stale badge. A recording is read once. A first
 * read that fails is tried once more on its own.
 */
export function useLiveQuery<T extends { provenance: Provenance }>(
  url: string | null,
  schema: z.ZodType<T>,
): QueryState<T> {
  const [kept, setKept] = useState<{ url: string; data: T } | null>(null);
  const cacheSeconds = kept?.url === url ? kept.data.provenance.cacheSeconds : null;
  const tick = useRefreshTick(cacheSeconds === null ? null : Math.max(1, cacheSeconds * REFRESH_SHARE_OF_CACHE));
  const state = useApiQuery(url, schema, tick);
  const retried = useRef<string | null>(null);
  const retry = state.status === "error" ? state.retry : undefined;
  useEffect(() => {
    if (retry === undefined || url === null || retried.current === url) return;
    const timer = setTimeout(() => {
      retried.current = url;
      retry();
    }, AUTO_RETRY_SECONDS * MS_PER_SECOND);
    return () => clearTimeout(timer);
  }, [retry, url]);
  if (state.status === "ready" && state.data !== kept?.data && url !== null) setKept({ url, data: state.data });
  if (url !== null && kept?.url === url && (state.status === "loading" || state.status === "error")) {
    return { status: "ready", data: kept.data };
  }
  return state;
}
