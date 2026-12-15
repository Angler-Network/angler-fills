import { parseDecimal } from "@/lib/shared/money";
import { HOURS_PER_DAY, MINUTES_PER_HOUR, MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/shared/time";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const TWO_DIGITS = 2;

const pad = (value: number) => String(value).padStart(TWO_DIGITS, "0");

/** Built by hand, not with Intl: the server and the browser print the same text whatever their locale or time zone. */
function parts(date: Date) {
  return {
    day: `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()] ?? ""} ${date.getUTCFullYear()}`,
    minute: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`,
    second: pad(date.getUTCSeconds()),
  };
}

const fromSeconds = (unixSeconds: number) => parts(new Date(unixSeconds * MS_PER_SECOND));

/** "13 Dec 2026, 05:24:07 UTC". */
export function formatUtcSecond(unixSeconds: number): string {
  const { day, minute, second } = fromSeconds(unixSeconds);
  return `${day}, ${minute}:${second} UTC`;
}

/** The clock time alone, "05:24:07 UTC", for a moment the reader just lived through. */
export function formatUtcClock(unixSeconds: number): string {
  const { minute, second } = fromSeconds(unixSeconds);
  return `${minute}:${second} UTC`;
}

/** "13 Dec 2026, 05:24 UTC". */
export function formatUtcMinute(unixSeconds: number): string {
  const { day, minute } = fromSeconds(unixSeconds);
  return `${day}, ${minute} UTC`;
}

/** The report's window and `dataAsOf` come as `YYYY-MM-DDTHH:MM` or as an ISO time: "13 Dec 2026, 05:24 UTC". */
export function formatUtcIso(iso: string): string {
  const { day, minute } = parts(new Date(iso.length === "YYYY-MM-DDTHH:MM".length ? `${iso}Z` : iso));
  return `${day}, ${minute} UTC`;
}

/** A day without its year, "14 Jun", for a span inside one year that the year beside it already names. */
export function formatUtcDayMonth(iso: string): string {
  const date = new Date(iso);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()] ?? ""}`;
}

/** A day, "14 Jun 2026". */
export function formatUtcDay(iso: string): string {
  return parts(new Date(iso)).day;
}

/** Whole seconds as the two largest units: `2 d 3 h`, `5 min 12 s`, `42 s`. The exact seconds belong in a tooltip. */
export function formatDelay(seconds: string): string {
  const total = parseDecimal(seconds).toDecimalPlaces(0).toNumber();
  const minutes = Math.floor(total / SECONDS_PER_MINUTE);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const days = Math.floor(hours / HOURS_PER_DAY);
  if (days > 0) return `${days} d ${hours % HOURS_PER_DAY} h`;
  if (hours > 0) return `${hours} h ${minutes % MINUTES_PER_HOUR} min`;
  if (minutes > 0) return `${minutes} min ${total % SECONDS_PER_MINUTE} s`;
  return `${total} s`;
}
