import type Decimal from "decimal.js";
import { z } from "zod";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { BPS_SCALE, Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import { LAMPORTS_PER_SOL } from "@/lib/shared/market/swap-cost";

/**
 * What the swap card expected of a swap made in this app, kept with its signature: the all-in cost it showed and the
 * arrival mid that cost was measured against. The swap's realized cost is measured against the same mid, so the two
 * differ only by what happened between the quote and the block.
 */
export const expectedRecordSchema = z.object({
  inputMint: z.string(),
  outputMint: z.string(),
  /** The quote the wallet signed, in base units. */
  inAmount: z.string(),
  quotedOutAmount: z.string(),
  /** The arrival mid, output per input in whole tokens. */
  midTokens: z.string(),
  inputDecimals: z.number().int(),
  outputDecimals: z.number().int(),
  /** The card's all-in cost in bps, and the network fee it counted in lamports. */
  expectedBps: z.string(),
  expectedFeeLamports: z.number().int(),
  /** The input's Coingecko value when the card priced it: it turns the network fee into bps. Null without a price. */
  valueInUsd: z.string().nullable(),
  /** The SOL price the card counted the fee at; both fees are priced with it. Null (or absent in older records): none. */
  solPriceUsd: z.string().nullish(),
  quotedAt: z.string(),
});

export type ExpectedRecord = z.infer<typeof expectedRecordSchema>;

const STORAGE_PREFIX = "angler-fills:expected:";

/** The record of each quote the card priced, kept until the quote is gone: the swap that signs it saves its record. */
const byQuote = new WeakMap<JupiterQuote, ExpectedRecord>();

export function noteExpected(quote: JupiterQuote, record: ExpectedRecord): void {
  byQuote.set(quote, record);
}

/** Keeps the record of the quote that was signed under its signature, in this browser only. */
export function saveExpected(quote: JupiterQuote, signature: string): void {
  const record = byQuote.get(quote);
  if (record === undefined) return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + signature, JSON.stringify(record));
  } catch {
    // A browser that keeps nothing (private mode, storage full) shows the measured cost alone.
  }
}

export function readExpected(signature: string): ExpectedRecord | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + signature);
    if (raw === null) return null;
    const parsed = expectedRecordSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type ExpectedVsRealized = {
  expectedBps: string;
  realizedBps: string;
  /** realized - expected. */
  differenceBps: string;
  /** Of the difference: the swap received less (or more) than its quote, against the mid. */
  landingBps: string;
  /** Of the difference: the fee paid against the fee counted, in bps of the value. Null without a value in USD. */
  feeBps: string | null;
  /** What the quote promised and what the swap received, in whole tokens of the output. */
  quotedOut: string;
  received: string;
};

/**
 * The realized cost of a swap made in this app against the arrival mid the card measured it with:
 *   realized = 1 - (bought / sold) / mid, plus the fee paid in bps of the value.
 * The difference from the expected cost is the landing (bought against the quote's amount, at the mid) and the fee
 * paid against the fee counted, both fees at the SOL price the card counted with. `soldAmount` and `boughtAmount` are
 * whole tokens, as the transaction shows them. No market price of this swap is needed, so a swap Coingecko cannot
 * price is compared too.
 */
export function compareRealized(
  record: ExpectedRecord,
  actual: { soldAmount: string; boughtAmount: string; feeLamports: number },
): ExpectedVsRealized {
  const mid = parseDecimal(record.midTokens);
  const sold = parseDecimal(actual.soldAmount);
  const share = (bought: Decimal) => new Money(1).minus(bought.div(sold).div(mid));
  const quotedOut = new Money(record.quotedOutAmount).div(new Money(10).pow(record.outputDecimals));
  const value = record.valueInUsd === null ? null : parseDecimal(record.valueInUsd);
  const solPrice =
    record.solPriceUsd === null || record.solPriceUsd === undefined ? null : parseDecimal(record.solPriceUsd);
  const feeBps = (lamports: number): Decimal =>
    value === null || solPrice === null
      ? new Money(0)
      : ratioToBps(new Money(lamports).div(LAMPORTS_PER_SOL).times(solPrice), value);
  const realized = share(parseDecimal(actual.boughtAmount)).times(BPS_SCALE).plus(feeBps(actual.feeLamports));
  const expected = parseDecimal(record.expectedBps);
  const landing = share(parseDecimal(actual.boughtAmount)).minus(share(quotedOut)).times(BPS_SCALE);
  return {
    expectedBps: toDecimalString(expected),
    realizedBps: toDecimalString(realized),
    differenceBps: toDecimalString(realized.minus(expected)),
    landingBps: toDecimalString(landing),
    feeBps:
      value === null || solPrice === null
        ? null
        : toDecimalString(feeBps(actual.feeLamports).minus(feeBps(record.expectedFeeLamports))),
    quotedOut: toDecimalString(quotedOut),
    received: actual.boughtAmount,
  };
}
