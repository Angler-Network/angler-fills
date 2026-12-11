"use client";

import { useNow } from "@/hooks/use-now";
import { formatDuration } from "@/lib/format";
import type { Provenance } from "@/lib/provenance";
import { staleAgeSeconds } from "@/lib/stale-read";
import { MS_PER_SECOND } from "@/lib/time";
import { Notice } from "./notice";

const AGE_TICK_MS = 5 * MS_PER_SECOND;

type StaleNoticeProps = {
  /** What is old: "price". */
  subject: string;
  read: Pick<Provenance, "readAt" | "mode" | "cacheSeconds">;
};

/** One line under figures that were read too long ago to be the figures of now. Nothing while the read is recent. */
export function StaleNotice({ subject, read }: StaleNoticeProps) {
  const staleSeconds = staleAgeSeconds(read, useNow(AGE_TICK_MS));
  if (staleSeconds === null) return null;
  return (
    <Notice size="label" tone="error">
      The {subject} is {formatDuration(staleSeconds)} old. Reload the page to read it again.
    </Notice>
  );
}
