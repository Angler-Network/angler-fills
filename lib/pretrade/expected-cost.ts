import type Decimal from "decimal.js";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { LAMPORTS_PER_SOL } from "@/lib/report/swap-cost";
import { Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/money";

/** A token of the trade: its decimals, and its Coingecko USD price or null when Coingecko has none. */
export type PricedToken = { decimals: number; priceUsd: string | null };

export type ExpectedCostInput = {
  quote: JupiterQuote;
  input: PricedToken;
  output: PricedToken;
  /** Coingecko USD price of SOL, for the network fee. */
  solPriceUsd: string | null;
  networkFeeLamports: number;
};

export type ExpectedCost =
  | { status: "no_input_price" }
  | {
      status: "priced";
      /** Input amount of the quote times the Coingecko price of the input token. The base of every bps figure. */
      valueInUsd: string;
      /** Jupiter's priceImpactPct as a magnitude (a fraction, 0.01 is 1%), and that share of the value in USD. */
      priceImpact: { fraction: string; usd: string };
      /** Fees the route reports. Legs paid in a token other than the input or output token are counted, not priced. */
      routeFees: { usd: string; unpricedLegs: number };
      /** Null usd when Coingecko has no SOL price: the total then leaves the network fee out. */
      networkFee: { lamports: number; usd: string | null };
      totalUsd: string;
      /** total / value in x 10000, the same denominator as `cost_bps` in the report. */
      totalBps: string;
    };

function positivePrice(price: string | null): Decimal | null {
  if (price === null) return null;
  const parsed = parseDecimal(price);
  return parsed.gt(0) ? parsed : null;
}

function toUnits(baseUnits: string, decimals: number): Decimal {
  return new Money(baseUnits).div(new Money(10).pow(decimals));
}

/**
 * The sign of `priceImpactPct` differs between Jupiter's endpoints (a loss is negative on Ultra), and a fraction
 * of 0.01 means 1%. The pre-trade cost uses the magnitude, so a loss is never shown as a gain.
 */
function priceImpactFraction(quote: JupiterQuote): Decimal {
  return parseDecimal(quote.priceImpactPct).abs();
}

function routeFees(quote: JupiterQuote, input: PricedToken, output: PricedToken): { usd: Decimal; unpriced: number } {
  let usd: Decimal = new Money(0);
  let unpriced = 0;
  for (const { swapInfo } of quote.routePlan) {
    if (!swapInfo.feeAmount || !swapInfo.feeMint || !/^\d+$/.test(swapInfo.feeAmount)) continue;
    if (new Money(swapInfo.feeAmount).isZero()) continue;
    const token =
      swapInfo.feeMint === quote.inputMint ? input : swapInfo.feeMint === quote.outputMint ? output : undefined;
    const price = token === undefined ? null : positivePrice(token.priceUsd);
    if (token === undefined || price === null) {
      unpriced += 1;
    } else {
      usd = usd.plus(toUnits(swapInfo.feeAmount, token.decimals).times(price));
    }
  }
  return { usd, unpriced };
}

/**
 * Expected cost of the trade in USD, from the quote and Coingecko prices:
 *   value_in    = input_amount x price(input token)
 *   price_impact = value_in x |priceImpactPct|
 *   route_fees  = sum of the fees the route reports, priced in the input or output token
 *   network_fee = lamports / 1e9 x price(SOL)
 *   total       = price_impact + route_fees + network_fee
 *   total_bps   = total / value_in x 10000
 * Jupiter may already count some pool fees inside its price impact, so the total can overstate by those fees.
 */
export function computeExpectedCost(args: ExpectedCostInput): ExpectedCost {
  const { quote, input, output, networkFeeLamports } = args;
  const inputPrice = positivePrice(input.priceUsd);
  const valueIn = inputPrice === null ? null : toUnits(quote.inAmount, input.decimals).times(inputPrice);
  if (valueIn === null || !valueIn.gt(0)) return { status: "no_input_price" };

  const fraction = priceImpactFraction(quote);
  const impactUsd = valueIn.times(fraction);
  const fees = routeFees(quote, input, output);
  const solPrice = positivePrice(args.solPriceUsd);
  const networkFeeUsd = solPrice === null ? null : new Money(networkFeeLamports).div(LAMPORTS_PER_SOL).times(solPrice);
  const total = impactUsd.plus(fees.usd).plus(networkFeeUsd ?? 0);

  return {
    status: "priced",
    valueInUsd: toDecimalString(valueIn),
    priceImpact: { fraction: toDecimalString(fraction), usd: toDecimalString(impactUsd) },
    routeFees: { usd: toDecimalString(fees.usd), unpricedLegs: fees.unpriced },
    networkFee: {
      lamports: networkFeeLamports,
      usd: networkFeeUsd === null ? null : toDecimalString(networkFeeUsd),
    },
    totalUsd: toDecimalString(total),
    totalBps: toDecimalString(ratioToBps(total, valueIn)),
  };
}
