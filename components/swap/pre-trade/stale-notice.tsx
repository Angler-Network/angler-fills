"use client";

import { useNow } from "@/hooks/use-now";
import { formatDuration } from "@/lib/shared/format";
import { type SeenRead, staleAgeSeconds } from "@/lib/shared/async/stale-read";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { Notice } from "../../ui/notice";

const AGE_TICK_MS = 5 * MS_PER_SECOND;

type StaleNoticeProps = {
  /** What is old: "price". */
  subject: string;
  read: SeenRead;
  /** A newer read is on its way: nothing is said until it has arrived or failed. */
  refreshing?: boolean;
};

/** One line under figures that were read too long ago to be the figures of now. Nothing while the read is recent. */
export function StaleNotice({ subject, read, refreshing = false }: StaleNoticeProps) {
  const now = useNow(AGE_TICK_MS);
  const staleSeconds = refreshing ? null : staleAgeSeconds(read, now);
  if (staleSeconds === null) return null;
  return (
    <Notice size="caption" tone="error">
      The {subject} is {formatDuration(staleSeconds)} old. Reload the page to read it again.
    </Notice>
  );
}
