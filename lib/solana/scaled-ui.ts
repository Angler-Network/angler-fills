import { z } from "zod";
import { Money, parsePositiveDecimal, toDecimalString } from "@/lib/money";
import { fromBaseUnits } from "@/lib/base-units";

const multiplierText = z.string().refine((value) => {
  try {
    parsePositiveDecimal(value);
    return true;
  } catch {
    return false;
  }
}, "a positive decimal");

/**
 * The `scaledUiAmountConfig` extension of a Token-2022 mint, as the RPC parses it. Wallets show a token's raw amount
 * times the multiplier in force (tokenized stocks: 8 after a split, 1.0261 after a dividend). `multiplier` holds until
 * `newMultiplierEffectiveTimestamp` (unix seconds), `newMultiplier` from then on. The mint keeps no older history.
 */
export const scaledUiConfigSchema = z.object({
  multiplier: multiplierText,
  newMultiplier: multiplierText,
  // Kit's RPC client reads an i64 as a bigint.
  newMultiplierEffectiveTimestamp: z.union([
    z.number().int().nonnegative(),
    z.bigint().nonnegative().transform(Number),
  ]),
});

/** The extension and when it was read from the mint: the source of every UI figure shown for it. */
export type ScaledUi = z.infer<typeof scaledUiConfigSchema> & { readAt: string };

/** The multiplier a wallet applies at `timestamp` (unix seconds). 1 for a mint without the extension. */
export function multiplierAt(scaledUi: ScaledUi | null | undefined, timestamp: number): string {
  if (!scaledUi) return "1";
  return timestamp >= scaledUi.newMultiplierEffectiveTimestamp ? scaledUi.newMultiplier : scaledUi.multiplier;
}

/** A raw token amount as the wallet shows it: raw x multiplier. */
export function toUiAmount(rawAmount: string, multiplier: string): string {
  return toDecimalString(new Money(rawAmount).mul(parsePositiveDecimal(multiplier)));
}

/** A price per raw token as the wallet's amount prices it: raw price / multiplier. The product with the UI amount is the same USD. */
export function toUiPrice(rawPrice: string, multiplier: string): string {
  return toDecimalString(new Money(rawPrice).div(parsePositiveDecimal(multiplier)));
}

/** Integer base units as the wallet shows them: `raw` is the on-chain amount, `ui` the one the wallet shows (equal without a multiplier). */
export function amountOfUnits(
  units: string,
  decimals: number,
  scaledUi: ScaledUi | null | undefined,
  timestamp: number,
): { raw: string; ui: string; multiplier: string } {
  const raw = fromBaseUnits(units, decimals);
  const multiplier = multiplierAt(scaledUi, timestamp);
  const ui = new Money(toUiAmount(raw, multiplier)).toDecimalPlaces(decimals, Money.ROUND_DOWN).toFixed();
  return { raw, ui, multiplier };
}
