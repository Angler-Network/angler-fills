"use client";

import { useNow } from "@/hooks/use-now";
import { formatRelativeTime } from "@/lib/shared/format";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/shared/time";

const TICK_MS = SECONDS_PER_MINUTE * MS_PER_SECOND;

/** "14m ago", counted in the reader's browser and renewed every minute. */
export function RelativeAge({ at }: { at: string }) {
  const now = useNow(TICK_MS);
  return (
    // The server's clock and the browser's differ by the time the page took to arrive.
    <time dateTime={at} suppressHydrationWarning className="shrink-0 tabular-nums text-app-faint">
      {formatRelativeTime((now - Date.parse(at)) / MS_PER_SECOND)}
    </time>
  );
}
