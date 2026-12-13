import type Decimal from "decimal.js";
import { BPS_SCALE, Money, parseDecimal } from "./money";
import { HOURS_PER_DAY, MINUTES_PER_HOUR, SECONDS_PER_MINUTE } from "./time";

/**
 * Every figure the pages print goes through this module, so one kind of number has one format. Display only: the
 * math never reads a rounded text, and an API answer keeps twelve significant digits (`roundDecimals`).
 */

export const NOT_AVAILABLE = "—";
/** The minus of a negative figure: U+2212, as wide as the plus, not the hyphen. */
export const MINUS = "\u2212";
const USD_PLACES = 2;
const SMALL_USD_SIGNIFICANT_DIGITS = 4;
const TOKEN_SIGNIFICANT_DIGITS = 6;
const PRICE_SIGNIFICANT_DIGITS = 6;
export const EXACT_SIGNIFICANT_DIGITS = 12;
const RATE_PERCENT_PLACES = 2;
const BPS_PLACES = 1;
const SHARE_SIGNIFICANT_DIGITS = 3;
const PERCENT_SCALE = 100;
const COMPACT_PLACES = 2;
const THOUSAND = 1000;
const COMPACT_STEPS = [
  { from: "1e9", suffix: "B" },
  { from: "1e6", suffix: "M" },
  { from: "1e3", suffix: "K" },
] as const;

function toDecimal(value: string | Decimal): Decimal {
  return typeof value === "string" ? parseDecimal(value) : value;
}

function groupThousands(integer: string): string {
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Plain notation with `places` decimals and thousands separators; a rounded zero has no minus sign. */
function fixedGrouped(value: Decimal, places: number): { sign: string; text: string } {
  const fixed = value.toFixed(places, Money.ROUND_HALF_UP);
  const unsigned = fixed.startsWith("-") ? fixed.slice(1) : fixed;
  const [integer = "0", fraction] = unsigned.split(".");
  const isZero = /^[0.]*$/.test(unsigned);
  return {
    sign: fixed.startsWith("-") && !isZero ? MINUS : "",
    text: `${groupThousands(integer)}${fraction === undefined ? "" : `.${fraction}`}`,
  };
}

/**
 * Plain notation with `significantDigits` significant digits and no trailing zeros. The integer part is never cut:
 * 123456789 stays 123456789.
 */
function significant(
  value: Decimal,
  significantDigits: number,
  rounding: Decimal.Rounding = Money.ROUND_HALF_UP,
): string {
  if (value.isZero()) return "0";
  const places = Math.max(significantDigits - 1 - value.e, 0);
  const fixed = value.toFixed(places, rounding);
  return places === 0 ? fixed : fixed.replace(/0+$/, "").replace(/\.$/, "");
}

/**
 * Dollars: two decimals from $1 up ($8,978.61), four significant digits below it ($0.1767, $0.00001859) so a
 * long-tail price or a small cost is never shown as $0.00. Below a dollar a figure keeps at least two decimals.
 */
export function formatUsd(value: string | Decimal): string {
  const decimal = toDecimal(value);
  const rounded = decimal.abs().lt(1)
    ? decimal.toSignificantDigits(SMALL_USD_SIGNIFICANT_DIGITS, Money.ROUND_HALF_UP)
    : decimal;
  if (rounded.abs().gte(1) || rounded.isZero()) {
    const { sign, text } = fixedGrouped(rounded, USD_PLACES);
    return `${sign}$${text}`;
  }
  const places = Math.max(SMALL_USD_SIGNIFICANT_DIGITS - 1 - rounded.e, USD_PLACES);
  const { sign, text } = fixedGrouped(rounded, places);
  return `${sign}$${text.replace(/(\.\d{2}\d*?)0+$/, "$1")}`;
}

/**
 * The USD price of one token, or "n/a" when the provider sent none. Six significant digits, not the two decimals of an
 * amount: a fill of 1.0049 and a market price of 1.0051 must not both read $1.00.
 */
export function formatTokenPrice(value: string | Decimal | null): string {
  if (value === null) return NOT_AVAILABLE;
  const decimal = toDecimal(value);
  const [integer = "0", fraction] = significant(decimal.abs(), PRICE_SIGNIFICANT_DIGITS).split(".");
  const sign = decimal.isNegative() && (integer !== "0" || fraction !== undefined) ? MINUS : "";
  return `${sign}$${groupThousands(integer)}${fraction === undefined ? "" : `.${fraction}`}`;
}

/** The parts of a price for a glance: `lead` + `zeros` (drawn as a subscript count, or none) + `digits`. */
export type CompactPrice = { lead: string; zeros: number | null; digits: string };

/** From this many zeros after the point, a price shows them as a count: $0.0₅1903, not $0.000001903. */
const SUBSCRIPT_FROM_ZEROS = 4;

/**
 * A price for a glance (the tape, a table): two decimals from $1 ($1,474.25), four significant digits under it
 * ($0.2037), and from four zeros after the point the zeros as a count ($0.0₅1903). The page draws `zeros` as a
 * subscript. Audits keep `formatTokenPrice`.
 */
export function compactPriceParts(value: string | Decimal): CompactPrice {
  const decimal = toDecimal(value);
  const sign = decimal.isNegative() ? MINUS : "";
  const abs = decimal.abs();
  if (abs.gte(1) || abs.isZero()) return { lead: `${sign}${formatUsd(abs)}`, zeros: null, digits: "" };
  const rounded = abs.toSignificantDigits(SMALL_USD_SIGNIFICANT_DIGITS, Money.ROUND_HALF_UP);
  const zeros = -rounded.e - 1;
  const fixed = rounded.toFixed();
  if (zeros < SUBSCRIPT_FROM_ZEROS) return { lead: `${sign}$${fixed}`, zeros: null, digits: "" };
  const digits = fixed.slice(2 + zeros).replace(/0+$/, "");
  return { lead: `${sign}$0.0`, zeros, digits };
}

/** The same price as plain text, for a title or a screen reader: "$0.000001903". */
export function compactPriceText(value: string | Decimal): string {
  const { lead, zeros, digits } = compactPriceParts(value);
  return zeros === null ? lead : `${lead}${"0".repeat(zeros - 1)}${digits}`;
}

/** A whole amount without decimals ("$1,000"), any other with the dollar rule ("$2.50"): what the user typed, as typed. */
export function formatUsdSize(value: string | Decimal): string {
  const decimal = toDecimal(value);
  return decimal.isInteger() ? formatUsdWhole(decimal) : formatUsd(decimal);
}

/** Rounded to whole dollars, for a pool's liquidity: large and approximate. */
export function formatUsdWhole(value: string | Decimal): string {
  const { sign, text } = fixedGrouped(toDecimal(value), 0);
  return `${sign}$${text}`;
}

/** Liquidity and volume: $1.23M. A value that rounds up to the next step moves to it: $1.00M, not $1,000.00K. */
export function formatUsdCompact(value: string | null): string {
  if (value === null) return NOT_AVAILABLE;
  const amount = parseDecimal(value);
  const start = COMPACT_STEPS.findIndex(({ from }) => amount.abs().gte(from));
  if (start === -1) return formatUsd(amount);
  const fits = (index: number) =>
    amount
      .div(COMPACT_STEPS[index]?.from ?? 1)
      .abs()
      .toDecimalPlaces(COMPACT_PLACES, Money.ROUND_HALF_UP)
      .lt(THOUSAND);
  const index = start > 0 && !fits(start) ? start - 1 : start;
  const step = COMPACT_STEPS[index];
  if (step === undefined) return formatUsd(amount);
  const { sign, text } = fixedGrouped(amount.div(step.from), COMPACT_PLACES);
  return `${sign}$${text}${step.suffix}`;
}

/**
 * A cost rate given in basis points: percent first, bps in brackets, "0.80% (80 bps)". The bps show one decimal when
 * they are not whole, so a cost of 150.4 bps never reads as the limit of 150 ("1.50% (150.4 bps)").
 */
export function formatRate(bps: string | Decimal): string {
  const { percent, basis } = formatRateParts(bps);
  return `${percent} (${basis})`;
}

/** The two halves of formatRate, for a layout that sets the percent large and the bps beside it: "0.02%" and "1.9 bps". */
export function formatRateParts(bps: string | Decimal): { percent: string; basis: string } {
  const decimal = toDecimal(bps);
  const percent = decimal.div(BPS_SCALE / PERCENT_SCALE).toFixed(RATE_PERCENT_PLACES, Money.ROUND_HALF_UP);
  const basis = decimal.toFixed(BPS_PLACES, Money.ROUND_HALF_UP).replace(/[.]0$/, "");
  const signed = (text: string, zero: string) => (text === `-${zero}` ? zero : text.replace(/^-/, MINUS));
  return { percent: `${signed(percent, "0.00")}%`, basis: `${signed(basis, "0")} bps` };
}

/** A share (0.02 is 2%) as a percent, rounded down: a share just under a threshold must not read as equal to it. */
export function formatPercent(share: string | Decimal): string {
  const percent = toDecimal(share).times(PERCENT_SCALE);
  return `${significant(percent, SHARE_SIGNIFICANT_DIGITS, Money.ROUND_DOWN).replace(/^-/, MINUS)}%`;
}

/** A change given in percent ("-4.25" is minus 4.25%), with its sign and two places: "+0.20%", "-4.25%", "0.00%". */
export function formatSignedPercent(percent: string | Decimal): string {
  const { sign, text } = fixedGrouped(toDecimal(percent), RATE_PERCENT_PLACES);
  return `${sign === "" && !/^[0.,]*$/.test(text) ? "+" : sign}${text}%`;
}

/** A token amount or a price ratio: six significant digits and thousands separators, the symbol after. */
export function formatTokenAmount(value: string | Decimal, symbol?: string): string {
  const rounded = toDecimal(value).toSignificantDigits(TOKEN_SIGNIFICANT_DIGITS, Money.ROUND_HALF_UP);
  const { sign, text } = fixedGrouped(rounded, rounded.decimalPlaces());
  return symbol === undefined ? `${sign}${text}` : `${sign}${text} ${symbol}`;
}

/** The unrounded figure of a row for a reader who redoes the sum: twelve significant digits, never an exponent. */
export function formatExact(value: string): string {
  try {
    return significant(parseDecimal(value), EXACT_SIGNIFICANT_DIGITS);
  } catch {
    return value;
  }
}

/** "42s", "14m", "3h 5m", "2d 4h": the two largest units from an hour up, so a long age stays short to read. */
export function formatDuration(seconds: number): string {
  const elapsed = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(elapsed / SECONDS_PER_MINUTE);
  if (minutes < 1) return `${elapsed}s`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < 1) return `${minutes}m`;
  const days = Math.floor(hours / HOURS_PER_DAY);
  const restMinutes = minutes % MINUTES_PER_HOUR;
  if (days < 1) return restMinutes === 0 ? `${hours}h` : `${hours}h ${restMinutes}m`;
  const restHours = hours % HOURS_PER_DAY;
  return restHours === 0 ? `${days}d` : `${days}d ${restHours}h`;
}

/** How long ago: "12s ago", "2m ago", "3h 5m ago". */
export function formatRelativeTime(seconds: number): string {
  return `${formatDuration(seconds)} ago`;
}

/** A whole number with thousands separators: "1,567". */
export function formatInteger(count: number): string {
  return count.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

/** A count with its noun, "1 swap", "1,567 headlines": the noun takes an "s" for any count but one. */
export function formatCount(count: number, noun: string): string {
  return `${formatInteger(count)} ${noun}${count === 1 ? "" : "s"}`;
}

const HIT_RATE_PLACES = 1;

/** "2 of 36 (5.6%)": the count first, then the rate at one place, half up. */
export function formatHitRate(winners: number, taken: number): string {
  if (taken === 0) return "none";
  const rate = new Money(winners).div(taken).times(PERCENT_SCALE).toFixed(HIT_RATE_PLACES, Money.ROUND_HALF_UP);
  return `${winners.toLocaleString("en-US")} of ${taken.toLocaleString("en-US")} (${rate}%)`;
}
