"use client";

import { useNow } from "@/hooks/use-now";
import { formatDuration } from "@/lib/shared/format";
import { type SeenRead, staleAgeSeconds } from "@/lib/shared/async/stale-read";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { Badge } from "./badge";

const AGE_TICK_MS = 5 * MS_PER_SECOND;

type ModeBadgeProps = {
  demoMode: boolean;
  /** The newest read on the page. Live and older than twice its cache time, the badge says Stale. */
  newestRead?: SeenRead;
  /** A newer read is on its way: the badge keeps saying Live until it has arrived or failed. */
  refreshing?: boolean;
};

/** Whether the page shows live data, the recorded fixtures, or live data that has not been read again in too long. Every screen has it next to its title. */
export function ModeBadge({ demoMode, newestRead, refreshing = false }: ModeBadgeProps) {
  const now = useNow(AGE_TICK_MS);
  if (demoMode) {
    return (
      <Badge
        tone="neutral"
        title="Demo mode: every figure comes from the recording made with the fixtures, not from now."
      >
        Demo: recorded
      </Badge>
    );
  }
  const staleSeconds = newestRead === undefined || refreshing ? null : staleAgeSeconds(newestRead, now);
  if (staleSeconds !== null) {
    return (
      <Badge
        tone="warn"
        title="The newest read on this page is older than twice the cache time and the page could not read again. The figures are not from now."
      >
        Stale · {formatDuration(staleSeconds)}
      </Badge>
    );
  }
  return (
    <Badge tone="live" title="Live mode: every figure is read from its provider while you use the page.">
      Live
    </Badge>
  );
}
