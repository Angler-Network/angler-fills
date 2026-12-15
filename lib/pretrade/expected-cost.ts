import type Decimal from "decimal.js";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { LAMPORTS_PER_SOL } from "@/lib/shared/market/swap-cost";
import { Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";

/** A token of the trade: its decimals, and its USD price in its default Coingecko pool or null when it has none. */
type PricedToken = { decimals: number; priceUsd: string | null };

export type ExpectedCostInput = {
  quote: JupiterQuote;
  input: PricedToken;
  output: PricedToken;
  /** USD price of SOL in its default Coingecko pool, for the network fee. */
  solPriceUsd: string | null;
  networkFeeLamports: number;
};

type CostFigure = {
  /** Value the trade is worth when the output is priced at its pool price. */
  valueOutUsd: string;
  /** value_in - value_out: what the fill gives up against the pool prices. Negative means the fill beats them: the route's pools are not the priced pools. */
  priceCostUsd: string;
  /** Network fee plus the price cost, a negative price cost counted as 0: the headline never reads as a discount. */
  totalUsd: string;
  /** total / value in x 10000, the same denominator as `cost_bps` in the report. */
  totalBps: string;
};

export type ExpectedCost =
  /** The cost needs a positive pool price for both tokens of the trade. */
  | { status: "no_price"; missing: ("input" | "output")[] }
  | {
      status: "priced";
      /** Input amount of the quote times the pool price of the input token. The base of every bps figure. */
      valueInUsd: string;
      /** Null usd when there is no SOL pool price: the totals then leave the network fee out. */
      networkFee: { lamports: number; usd: string | null };
      /** At the quote's `outAmount`. */
      expected: CostFigure;
      /** At the quote's `otherAmountThreshold`: the least the swap can pay out within its slippage. */
      worstCase: CostFigure;
      /** Jupiter's own figures, for information. They are inside `outAmount` already and are not added to the total. */
      jupiter: {
        priceImpact: { fraction: string; usd: string };
        /** Legs paid in a token other than the input or output token are counted, not priced. */
        routeFees: { usd: string; unpricedLegs: number };
      };
    };

function positivePrice(price: string | null): Decimal | null {
  if (price === null) return null;
  const parsed = parseDecimal(price);
  return parsed.gt(0) ? parsed : null;
}

function toUnits(baseUnits: string, decimals: number): Decimal {
  return new Money(baseUnits).div(new Money(10).pow(decimals));
}

/** The sign of `priceImpactPct` differs between Jupiter's endpoints (a loss is negative on Ultra), so the card shows the magnitude. */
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

function costFigure(valueIn: Decimal, valueOut: Decimal, networkFeeUsd: Decimal | null): CostFigure {
  const priceCost = valueIn.minus(valueOut);
  const total = (priceCost.lt(0) ? new Money(0) : priceCost).plus(networkFeeUsd ?? 0);
  return {
    valueOutUsd: toDecimalString(valueOut),
    priceCostUsd: toDecimalString(priceCost),
    totalUsd: toDecimalString(total),
    totalBps: toDecimalString(ratioToBps(total, valueIn)),
  };
}

/**
 * Expected cost of the trade in USD against the tokens' pool prices (docs/architecture.md): every price is the token's
 * price in its default Coingecko pool, one source and one read, so a gap between two sources cannot pass for a cost.
 *   value_in    = inAmount  x price(input token)
 *   value_out   = outAmount x price(output token)
 *   price_cost  = value_in - value_out
 *   network_fee = lamports / 1e9 x price(SOL)
 *   total       = max(price_cost, 0) + network_fee
 *   total_bps   = total / value_in x 10000
 * `outAmount` is already after the price impact and the pool fees, so Jupiter's price impact and route fees are
 * shown as information and never added. The worst case is the same sum at `otherAmountThreshold`.
 */
export function computeExpectedCost(args: ExpectedCostInput): ExpectedCost {
  const { quote, input, output, networkFeeLamports } = args;
  const inputPrice = positivePrice(input.priceUsd);
  const outputPrice = positivePrice(output.priceUsd);
  if (inputPrice === null || outputPrice === null) {
    return {
      status: "no_price",
      missing: [
        ...(inputPrice === null ? ["input" as const] : []),
        ...(outputPrice === null ? ["output" as const] : []),
      ],
    };
  }
  const valueIn = toUnits(quote.inAmount, input.decimals).times(inputPrice);
  if (!valueIn.gt(0)) return { status: "no_price", missing: ["input"] };

  const solPrice = positivePrice(args.solPriceUsd);
  const networkFeeUsd = solPrice === null ? null : new Money(networkFeeLamports).div(LAMPORTS_PER_SOL).times(solPrice);
  const fraction = priceImpactFraction(quote);
  const fees = routeFees(quote, input, output);

  return {
    status: "priced",
    valueInUsd: toDecimalString(valueIn),
    networkFee: { lamports: networkFeeLamports, usd: networkFeeUsd === null ? null : toDecimalString(networkFeeUsd) },
    expected: costFigure(valueIn, toUnits(quote.outAmount, output.decimals).times(outputPrice), networkFeeUsd),
    worstCase: costFigure(
      valueIn,
      toUnits(quote.otherAmountThreshold, output.decimals).times(outputPrice),
      networkFeeUsd,
    ),
    jupiter: {
      priceImpact: { fraction: toDecimalString(fraction), usd: toDecimalString(valueIn.times(fraction)) },
      routeFees: { usd: toDecimalString(fees.usd), unpricedLegs: fees.unpriced },
    },
  };
}
