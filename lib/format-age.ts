import { HOURS_PER_DAY, SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from "./time";

/** How long ago, in the largest unit that is at least one: "12 s ago", "2 min ago", "3 h ago", "2 d ago". */
export function formatAge(seconds: number): string {
  const elapsed = Math.max(0, Math.floor(seconds));
  if (elapsed < SECONDS_PER_MINUTE) return `${elapsed} s ago`;
  if (elapsed < SECONDS_PER_HOUR) return `${Math.floor(elapsed / SECONDS_PER_MINUTE)} min ago`;
  if (elapsed < SECONDS_PER_HOUR * HOURS_PER_DAY) return `${Math.floor(elapsed / SECONDS_PER_HOUR)} h ago`;
  return `${Math.floor(elapsed / (SECONDS_PER_HOUR * HOURS_PER_DAY))} d ago`;
}
