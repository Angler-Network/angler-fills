const MILLISECONDS_PER_SECOND = 1000;
const SECOND_END = "yyyy-mm-dd hh:mm:ss".length;
const TIME_START = "yyyy-mm-dd ".length;
const MINUTE_END = "yyyy-mm-dd hh:mm".length;

/** UTC and fixed, so the server and the browser print the same text whatever the locale or time zone. */
function utcText(unixSeconds: number, end: number): string {
  return `${new Date(unixSeconds * MILLISECONDS_PER_SECOND).toISOString().replace("T", " ").slice(0, end)} UTC`;
}

export function formatUtcSecond(unixSeconds: number): string {
  return utcText(unixSeconds, SECOND_END);
}

/** The clock time alone, `hh:mm:ss UTC`, for a moment the reader just lived through. */
export function formatUtcClock(unixSeconds: number): string {
  return utcText(unixSeconds, SECOND_END).slice(TIME_START);
}

export function formatUtcMinute(unixSeconds: number): string {
  return utcText(unixSeconds, MINUTE_END);
}

/** The report's window and `dataAsOf` come as `YYYY-MM-DDTHH:MM` or as an ISO time. */
export function formatUtcIso(iso: string): string {
  return `${iso.replace("T", " ").slice(0, MINUTE_END)} UTC`;
}
