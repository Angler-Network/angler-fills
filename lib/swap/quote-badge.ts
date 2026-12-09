import { MS_PER_SECOND } from "@/lib/time";

export type QuoteBadge = { tone: "live" | "warn" | "neutral"; text: string };

type QuoteBadgeInput = { status: "ready"; fetchedAt: number } | { status: "idle" | "loading" | "expired" | "error" };

/**
 * The state of the card's quote in one word. A fresh quote shows the seconds left, never more than its validity: the
 * clock ticks once a second, so a quote that arrives between two ticks would otherwise read one second too many.
 */
export function quoteBadge(state: QuoteBadgeInput, maxAgeSeconds: number, nowMs: number): QuoteBadge {
  switch (state.status) {
    case "ready": {
      const left = Math.ceil((state.fetchedAt + maxAgeSeconds * MS_PER_SECOND - nowMs) / MS_PER_SECOND);
      const seconds = Math.min(maxAgeSeconds, Math.max(0, left));
      // The badge is upper case: a unit symbol would read "30 S LEFT".
      return { tone: "live", text: `Fresh, ${seconds} ${seconds === 1 ? "second" : "seconds"} left` };
    }
    case "expired":
      return { tone: "warn", text: "Expired" };
    case "error":
      return { tone: "warn", text: "Failed" };
    default:
      return { tone: "neutral", text: "Refreshing" };
  }
}
