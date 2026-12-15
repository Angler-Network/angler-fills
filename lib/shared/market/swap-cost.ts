import type Decimal from "decimal.js";
import { parseDecimal, parsePositiveDecimal, ratioToBps, toDecimalString } from "../money";
import { marketPrice, type MarketPrice } from "./market-price";
import {
  type PriceDeviation,
  priceDeviation,
  type ReliabilityParams,
  type UnreliableReason,
  unreliableReasons,
} from "../../report/math/reliability";
import { flagThinLiquidity, type ThinLiquidity } from "./thin-liquidity";
import type { SolPool, Swap, SwapMarketData } from "../../report/types";

export const LAMPORTS_PER_SOL = 1_000_000_000;

export type SwapCostParams = ReliabilityParams & {
  /** Decimal string, for example "0.01" for 1%. */
  thinLiquidityTradeShare: string;
};

/** The base and priority fee of a priced network fee, in lamports and in USD at the same SOL price as the whole fee. */
type PricedFeeParts = { baseLamports: string; priorityLamports: string; baseUsd: string; priorityUsd: string };

type NetworkFee =
  | {
      status: "priced";
      lamports: string;
      solBenchmark: MarketPrice;
      solPool: SolPool;
      usd: string;
      /** Null when the transaction's signatures were not read: the fee is not split. */
      parts: PricedFeeParts | null;
    }
  /** The lamports are the transaction's whole fee. Another swap of the same transaction adds it to its cost. */
  | { status: "counted_on_another_swap"; lamports: string }
  | { status: "unavailable"; reason: "unknown_lamports" | "rpc_limited" };

/** Every figure of a swap that has a market price. A row that is not in the totals shows the same figures. */
type CostFields = {
  swap: Swap;
  /** Sold token per bought token, from the swap's own amounts. */
  fillPrice: string;
  soldBenchmark: MarketPrice;
  boughtBenchmark: MarketPrice;
  valueIn: string;
  valueOut: string;
  priceCost: string;
  networkFee: NetworkFee;
  /** price_cost plus the network fee when it is priced. Without a priced fee it is price_cost alone. */
  totalCost: string;
  costBps: string;
  thinLiquidity: ThinLiquidity;
  /** A deviation above the limit makes the market price unreliable. */
  deviation: PriceDeviation;
};

export type PricedSwap = CostFields & { status: "priced" };

type MissingBenchmark = "sold_token" | "bought_token" | "sol";

type UnpricedSwap = {
  status: "no_market_price";
  swap: Swap;
  missing: readonly MissingBenchmark[];
};

/**
 * The method gives a cost, but the market price fails a rule of `unreliableReasons`. The row shows that cost, marked
 * as not in the totals, with the figures behind it and every failed rule. No total counts it.
 */
type UnreliableSwap = CostFields & { status: "unreliable_market_price"; reasons: readonly UnreliableReason[] };

/** A sold or bought amount that is zero, negative or not a decimal. One bad swap must not stop the report. */
type InvalidAmountSwap = {
  status: "invalid_amount";
  swap: Swap;
};

/**
 * A token of the swap is a Token-2022 mint that could not be read, so the unit of its amounts and prices (raw or the
 * wallet's) is not known and the cost may be off by the multiplier. Not priced and in no total, until a later report
 * reads the mint.
 */
type UnreadMultiplierSwap = {
  status: "multiplier_not_read";
  swap: Swap;
  /** The mints that could not be read. */
  mints: readonly string[];
};

/**
 * The report spent its Coingecko call budget before it read this swap's market data (`REPORT_MAX_COINGECKO_CALLS`).
 * Not priced and in no total. The wallet's swaps are read in the order Coingecko lists them, so the later ones are cut.
 */
type BudgetExhaustedSwap = {
  status: "budget_exhausted";
  swap: Swap;
};

export type SwapCost =
  PricedSwap | UnpricedSwap | UnreliableSwap | InvalidAmountSwap | UnreadMultiplierSwap | BudgetExhaustedSwap;

export function budgetExhausted(swap: Swap): SwapCost {
  return { status: "budget_exhausted", swap };
}

function positiveAmount(value: string): Decimal | null {
  try {
    return parsePositiveDecimal(value);
  } catch {
    return null;
  }
}

/** Null when the lamports are known but no SOL price is within the gap: the swap then has no market price. */
function priceNetworkFee(swap: Swap, market: SwapMarketData, params: SwapCostParams): NetworkFee | null {
  if (swap.networkFeeLamports === null) {
    return { status: "unavailable", reason: swap.networkFeeRpcLimited ? "rpc_limited" : "unknown_lamports" };
  }
  if (swap.networkFeeCountedOnAnotherSwap) {
    return { status: "counted_on_another_swap", lamports: swap.networkFeeLamports };
  }
  const solBenchmark = marketPrice(market.solCandles, swap.timestamp, params.marketPriceMaxGapMinutes);
  if (solBenchmark === null || market.solPool === null) {
    return null;
  }
  const solPrice = parseDecimal(solBenchmark.price);
  const toUsd = (lamports: string) => toDecimalString(parseDecimal(lamports).div(LAMPORTS_PER_SOL).times(solPrice));
  const parts = swap.networkFeeParts;
  return {
    status: "priced",
    lamports: swap.networkFeeLamports,
    solBenchmark,
    solPool: market.solPool,
    usd: toUsd(swap.networkFeeLamports),
    parts:
      parts === null
        ? null
        : { ...parts, baseUsd: toUsd(parts.baseLamports), priorityUsd: toUsd(parts.priorityLamports) },
  };
}

/**
 * The cost of one swap in USD against the market benchmark. Formulas, as in docs/architecture.md:
 *   fill        = sold_amount / bought_amount
 *   value_in    = sold_amount   x benchmark(sold token)
 *   value_out   = bought_amount x benchmark(bought token)
 *   price_cost  = value_in - value_out
 *   network_fee = lamports / 1e9 x benchmark(SOL)
 *     = base (5000 lamports per signature) + priority (the rest), each priced the same way
 *   total_cost  = price_cost + network_fee
 *   cost_bps    = total_cost / value_in x 10000
 * The executed USD prices of the swap are not an input of any formula.
 * A swap whose benchmarks fail a reliability rule is "unreliable_market_price": it has the figures of a priced swap
 * and the failed rules, and no total counts it.
 */
export function computeSwapCost(swap: Swap, market: SwapMarketData, params: SwapCostParams): SwapCost {
  const unread = (swap.scaledUi ?? []).flatMap((entry) => (entry.unit === "not_read" ? [entry.mint] : []));
  if (unread.length > 0) return { status: "multiplier_not_read", swap, mints: unread };
  const soldAmount = positiveAmount(swap.sold.amount);
  const boughtAmount = positiveAmount(swap.bought.amount);
  if (soldAmount === null || boughtAmount === null) {
    return { status: "invalid_amount", swap };
  }

  const soldBenchmark = marketPrice(market.soldCandles, swap.timestamp, params.marketPriceMaxGapMinutes);
  const boughtBenchmark = marketPrice(market.boughtCandles, swap.timestamp, params.marketPriceMaxGapMinutes);

  const networkFee = priceNetworkFee(swap, market, params);

  if (soldBenchmark === null || boughtBenchmark === null || networkFee === null) {
    const missing: MissingBenchmark[] = [];
    if (soldBenchmark === null) missing.push("sold_token");
    if (boughtBenchmark === null) missing.push("bought_token");
    if (networkFee === null) missing.push("sol");
    return { status: "no_market_price", swap, missing };
  }

  const valueIn = soldAmount.times(parseDecimal(soldBenchmark.price));
  const valueOut = boughtAmount.times(parseDecimal(boughtBenchmark.price));
  const fillPrice = soldAmount.div(boughtAmount);
  const priceCost = valueIn.minus(valueOut);
  const totalCost = networkFee.status === "priced" ? priceCost.plus(networkFee.usd) : priceCost;
  const deviation = priceDeviation(valueIn, valueOut, params.maxPriceDeviationBps);
  const fields: CostFields = {
    swap,
    fillPrice: toDecimalString(fillPrice),
    soldBenchmark,
    boughtBenchmark,
    valueIn: toDecimalString(valueIn),
    valueOut: toDecimalString(valueOut),
    priceCost: toDecimalString(priceCost),
    networkFee,
    totalCost: toDecimalString(totalCost),
    costBps: toDecimalString(ratioToBps(totalCost, valueIn)),
    thinLiquidity: flagThinLiquidity(valueIn, market.poolLiquidityUsd, params.thinLiquidityTradeShare),
    deviation,
  };

  const reasons = unreliableReasons({ soldBenchmark, boughtBenchmark, deviation }, params);
  return reasons.length > 0
    ? { ...fields, status: "unreliable_market_price", reasons }
    : { ...fields, status: "priced" };
}
