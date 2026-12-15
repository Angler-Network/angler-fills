"use client";

import { NewsRow } from "@/components/headline/arm/news-row";
import { formatUtcIso } from "@/lib/shared/format-time";
import { useNow } from "@/hooks/use-now";
import { rejectionReason } from "@/lib/headline/arm/poll/matcher";
import type { NewsPollState } from "@/lib/headline/arm/poll/poll-state";
import { formatRelativeTime } from "@/lib/shared/format";
import { MS_PER_SECOND } from "@/lib/shared/time";

const TICK_MS = MS_PER_SECOND;
const RING_RADIUS = 14;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

type ArmedStatusProps = {
  poll: NewsPollState;
  pollSeconds: number;
  minImportance: number;
  /** The symbol of the token the rule watches. */
  symbol: string;
};

/** A ring that empties until the next poll. */
function Countdown({ secondsLeft, pollSeconds }: { secondsLeft: number; pollSeconds: number }) {
  const share = Math.min(1, Math.max(0, secondsLeft / pollSeconds));
  return (
    <svg
      viewBox="0 0 36 36"
      className="size-9 shrink-0 -rotate-90"
      role="img"
      aria-label={`Next check in ${secondsLeft} s`}
    >
      <circle cx="18" cy="18" r={RING_RADIUS} fill="none" strokeWidth="3" className="stroke-app-chip" />
      <circle
        cx="18"
        cy="18"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - share)}
        className="stroke-app-brand"
      />
    </svg>
  );
}

/** What an armed rule is doing: when it looks next, when it last looked, and the newest headlines with why none matched. */
export function ArmedStatus({ poll, pollSeconds, minImportance, symbol }: ArmedStatusProps) {
  const now = useNow(TICK_MS);
  if (poll.lastPollAt === null) return <p className="text-caption text-app-muted">Waiting for the first check…</p>;
  const secondsLeft = poll.nextPollAt === null ? 0 : Math.max(0, Math.ceil((poll.nextPollAt - now) / MS_PER_SECOND));
  const sinceMs = poll.after === null ? 0 : Date.parse(poll.after);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Countdown secondsLeft={secondsLeft} pollSeconds={pollSeconds} />
        <div className="flex flex-col">
          <p className="text-control text-app-ink">Watching {symbol} news.</p>
          <p className="text-caption text-app-muted tabular-nums">
            Last check {formatRelativeTime((now - poll.lastPollAt) / MS_PER_SECOND)}, next in {secondsLeft} s.
          </p>
        </div>
      </div>
      {poll.recent.length > 0 && (
        <ul aria-label="Newest headlines and why they did not match" className="flex flex-col">
          {poll.recent.map((item) => (
            <li key={item.id}>
              <NewsRow
                {...item}
                importance={item.importanceScore}
                meta={`Read ${formatUtcIso(item.ingestedAt)}`}
                compact
              >
                <p className="mt-1 text-[11px] text-app-muted">
                  {rejectionReason(item, { minImportance, sinceMs, seen: new Set() }) ?? "Matches"}
                </p>
              </NewsRow>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
