import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/** "42 s", "14 min", "3 h 5 min", "2 d 4 h": the two largest units, so a long age stays short to read. */
export function formatAge(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  if (minutes < 1) return `${seconds} s`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < 1) return `${minutes} min`;
  const days = Math.floor(hours / HOURS_PER_DAY);
  if (days < 1) return minutes % MINUTES_PER_HOUR === 0 ? `${hours} h` : `${hours} h ${minutes % MINUTES_PER_HOUR} min`;
  return hours % HOURS_PER_DAY === 0 ? `${days} d` : `${days} d ${hours % HOURS_PER_DAY} h`;
}
