import { referenceAmount, type RoundTrip, roundTripShares } from "@/lib/jupiter/quoted-cost";
import type { QuoteAmounts } from "@/lib/jupiter/quoted-cost";
import { BPS_SCALE, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { sizeToBaseUnits } from "@/lib/headline/arm/trigger/size";

/** The sizes the rule is priced at side by side: a small, the default and a large trade, in USD. */
const LADDER_SIZES_USD = ["100", "1000", "5000"] as const;

/** The swap a size asks Jupiter for: the input at size and at the reference, and the reference size in USD. */
export type LadderPlan = { sizeUsd: string; amount: string; referenceAmount: string };

/** The input of each size in base units, at the input's price; a size below one base unit is left out. */
export function ladderPlans(
  input: { priceUsd: string; decimals: number },
  referenceUsd: string,
  sizes: readonly string[] = LADDER_SIZES_USD,
): LadderPlan[] {
  return sizes.flatMap((sizeUsd) => {
    const amount = sizeToBaseUnits(sizeUsd, input.priceUsd, input.decimals);
    return amount === null
      ? []
      : [{ sizeUsd, amount, referenceAmount: referenceAmount(amount, sizeUsd, referenceUsd) }];
  });
}

/** One size's round trip in bps, the network fee of both swaps included, and its parts. */
export type LadderRow = {
  sizeUsd: string;
  roundTripBps: string;
  entryImpactBps: string;
  exitImpactBps: string;
  routeBps: string;
};

/**
 * The row of one size from its four quotes: the round trip from Jupiter alone (`roundTripShares`) plus one network fee
 * per swap, the fee in bps of this size.
 */
export function ladderRow(
  sizeUsd: string,
  quotes: { entry: QuoteAmounts; entryReference: QuoteAmounts; exit: QuoteAmounts; exitReference: QuoteAmounts },
  networkFeeUsd: string | null,
): LadderRow {
  const trip: RoundTrip = roundTripShares(
    { size: quotes.entry, reference: quotes.entryReference },
    { size: quotes.exit, reference: quotes.exitReference },
  );
  const bps = (share: string) => parseDecimal(share).times(BPS_SCALE);
  const feeBps =
    networkFeeUsd === null
      ? parseDecimal("0")
      : parseDecimal(networkFeeUsd).div(parseDecimal(sizeUsd)).times(BPS_SCALE);
  return {
    sizeUsd,
    roundTripBps: toDecimalString(bps(trip.total).plus(feeBps.times(2))),
    entryImpactBps: toDecimalString(bps(trip.entryImpact)),
    exitImpactBps: toDecimalString(bps(trip.exitImpact)),
    routeBps: toDecimalString(bps(trip.route)),
  };
}
