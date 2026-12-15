import type Decimal from "decimal.js";
import { Money, parseDecimal, ratioToBps, toDecimalString } from "../../shared/money";
import { MS_PER_SECOND } from "@/lib/shared/time";
import type { PricedSwap, SwapCost } from "../../shared/market/swap-cost";
import type { Swap } from "../types";
import { assumedUnitBoundUsd } from "./unit-bound";

type CostTotals = {
  swaps: number;
  valueIn: string;
  priceCost: string;
  networkFee: string;
  totalCost: string;
  /** total_cost / value_in x 10000 of the sums, not an average of the rows' bps. */
  costBps: string;
  /** Swaps among `swaps` that have a scaled token whose unit is an assumption (`converted_assumed`). */
  assumedUnitSwaps: number;
  /** The sum of their bounds (`assumedUnitBoundUsd`): the most their summed cost can be off by, in USD. */
  assumedUnitBound: string;
};

type KeyedTotals = CostTotals & { key: string };

/** One pool and the token the wallet traded in it. `poolLiquidityUsd` is the pool's current reserve (today's value), null when unknown. */
type PoolTotals = KeyedTotals & {
  token: string;
  /** The other token of the pool, as the wallet's swaps in it show: with `token`, the pair's name. */
  pairedWith: string;
  dex: string;
  poolLiquidityUsd: string | null;
};

export type ReportTotals = {
  overall: CostTotals;
  byToken: KeyedTotals[];
  byVenue: KeyedTotals[];
  byDay: KeyedTotals[];
  /** `key` is the pool address. Sorted by cost rate, the dearest pool first. */
  byPool: PoolTotals[];
  swapsWithoutMarketPrice: number;
  swapsWithUnreliableMarketPrice: number;
  /**
   * Network fee, in USD, of the unreliable swaps that carry it: a transaction whose swaps are all unreliable has no
   * swap in the totals to take its fee. The fee of an unreliable swap in a transaction with a priced swap is not here:
   * the priced swap carries it.
   */
  unreliableNetworkFee: string;
  /**
   * `overall.networkFee` as its base fee and its priority fee, in USD. `unsplit` is the fee of the priced swaps whose
   * transaction's signatures were not read. The totals by token, venue, day and pool are not split.
   */
  networkFeeParts: { base: string; priority: string; unsplit: string };
  /** Sum of the `totalCost` of the unreliable swaps, network fee included: the amount that is not in `overall`. */
  unreliableTotalCost: string;
  swapsWithInvalidAmount: number;
  /** Swaps with a token whose Token-2022 mint could not be read: the unit of their amounts is unknown, so they are not priced. */
  swapsMultiplierNotRead: number;
  /** The distinct mints behind `swapsMultiplierNotRead`: what a reload has to read again. */
  mintsMultiplierNotRead: number;
  /** Swaps the report could not read the market of within its Coingecko call budget: not priced, in no total. */
  swapsBudgetExhausted: number;
  /** Priced swaps whose total_cost has no network fee, because the transaction's lamports are unknown. */
  swapsWithoutNetworkFee: number;
  /** The part of `swapsWithoutNetworkFee` the Solana RPC would not serve: the fee exists and a later report may read it. */
  swapsNetworkFeeRpcLimited: number;
  /** The distinct transactions of all swaps, priced or not, whose fee the RPC limited: what a reload has to read again. */
  transactionsNetworkFeeRpcLimited: number;
  excludedAnomalous: number;
};

export type TotalsOptions = {
  /** Addresses of quote assets (stablecoins, SOL). The set comes from the caller, not from a list in code. */
  quoteAssets: ReadonlySet<string>;
  /** Anomalous trades are dropped when the swaps are read, so only the caller knows how many. */
  excludedAnomalous: number;
};

/** The non-quote side of a swap. When both or neither side is a quote asset, the bought side. */
export function tokenOf(swap: Pick<Swap, "sold" | "bought">, quoteAssets: ReadonlySet<string>): string {
  const soldIsQuote = quoteAssets.has(swap.sold.address);
  const boughtIsQuote = quoteAssets.has(swap.bought.address);
  return boughtIsQuote && !soldIsQuote ? swap.sold.address : swap.bought.address;
}

function utcDay(timestamp: number): string {
  return new Date(timestamp * MS_PER_SECOND).toISOString().slice(0, 10);
}

function sumRows(rows: readonly PricedSwap[]): CostTotals {
  let valueIn: Decimal = new Money(0);
  let priceCost: Decimal = new Money(0);
  let networkFee: Decimal = new Money(0);
  let totalCost: Decimal = new Money(0);
  let assumedUnitBound: Decimal = new Money(0);
  let assumedUnitSwaps = 0;
  for (const row of rows) {
    const bound = assumedUnitBoundUsd(row);
    if (bound.gt(0)) assumedUnitSwaps += 1;
    assumedUnitBound = assumedUnitBound.plus(bound);
    valueIn = valueIn.plus(row.valueIn);
    priceCost = priceCost.plus(row.priceCost);
    networkFee = row.networkFee.status === "priced" ? networkFee.plus(row.networkFee.usd) : networkFee;
    totalCost = totalCost.plus(row.totalCost);
  }
  return {
    swaps: rows.length,
    valueIn: toDecimalString(valueIn),
    priceCost: toDecimalString(priceCost),
    networkFee: toDecimalString(networkFee),
    totalCost: toDecimalString(totalCost),
    costBps: valueIn.gt(0) ? toDecimalString(ratioToBps(totalCost, valueIn)) : "0",
    assumedUnitSwaps,
    assumedUnitBound: toDecimalString(assumedUnitBound),
  };
}

function groupTotals(rows: readonly PricedSwap[], keyOf: (row: PricedSwap) => string): KeyedTotals[] {
  const groups = new Map<string, PricedSwap[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [row]);
    } else {
      group.push(row);
    }
  }
  return [...groups].map(([key, group]) => ({ key, ...sumRows(group) }));
}

// Plain code-unit order, the same on every machine. localeCompare depends on the ICU data and the locale.
function byKey(a: KeyedTotals, b: KeyedTotals): number {
  if (a.key === b.key) return 0;
  return a.key < b.key ? -1 : 1;
}

function byCostDescending(a: KeyedTotals, b: KeyedTotals): number {
  return parseDecimal(b.totalCost).cmp(a.totalCost) || byKey(a, b);
}

function byRateDescending(a: PoolTotals, b: PoolTotals): number {
  return parseDecimal(b.costBps).cmp(a.costBps) || byKey(a, b);
}

function poolTotals(rows: readonly PricedSwap[], quoteAssets: ReadonlySet<string>): PoolTotals[] {
  const groups = new Map<string, [PricedSwap, ...PricedSwap[]]>();
  for (const row of rows) {
    const key = `${row.swap.poolAddress} ${tokenOf(row.swap, quoteAssets)}`;
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [row]);
    } else {
      group.push(row);
    }
  }
  return [...groups.values()]
    .map((group) => {
      const [first] = group;
      return {
        key: first.swap.poolAddress,
        token: tokenOf(first.swap, quoteAssets),
        pairedWith:
          first.swap.sold.address === tokenOf(first.swap, quoteAssets)
            ? first.swap.bought.address
            : first.swap.sold.address,
        dex: first.swap.dex,
        poolLiquidityUsd: first.thinLiquidity.poolLiquidityUsd,
        ...sumRows(group),
      };
    })
    .sort(byRateDescending);
}

function feeParts(rows: readonly PricedSwap[]): ReportTotals["networkFeeParts"] {
  let base: Decimal = new Money(0);
  let priority: Decimal = new Money(0);
  let unsplit: Decimal = new Money(0);
  for (const { networkFee } of rows) {
    if (networkFee.status !== "priced") continue;
    if (networkFee.parts === null) {
      unsplit = unsplit.plus(networkFee.usd);
    } else {
      base = base.plus(networkFee.parts.baseUsd);
      priority = priority.plus(networkFee.parts.priorityUsd);
    }
  }
  return { base: toDecimalString(base), priority: toDecimalString(priority), unsplit: toDecimalString(unsplit) };
}

function unreliableFee(results: readonly SwapCost[]): string {
  let fee: Decimal = new Money(0);
  for (const result of results) {
    if (result.status === "unreliable_market_price" && result.networkFee.status === "priced") {
      fee = fee.plus(result.networkFee.usd);
    }
  }
  return toDecimalString(fee);
}

function unreliableCost(results: readonly SwapCost[]): string {
  let cost: Decimal = new Money(0);
  for (const result of results) {
    if (result.status === "unreliable_market_price") cost = cost.plus(result.totalCost);
  }
  return toDecimalString(cost);
}

/** Totals are sums of the per-swap decimals. Swaps without a market price, with an unreliable one, with an invalid amount, with a multiplier that was not read or past the call budget are counted and left out. */
export function computeTotals(results: readonly SwapCost[], options: TotalsOptions): ReportTotals {
  const priced = results.filter((result): result is PricedSwap => result.status === "priced");
  return {
    overall: sumRows(priced),
    byToken: groupTotals(priced, (row) => tokenOf(row.swap, options.quoteAssets)).sort(byCostDescending),
    byVenue: groupTotals(priced, (row) => row.swap.dex).sort(byCostDescending),
    byDay: groupTotals(priced, (row) => utcDay(row.swap.timestamp)).sort(byKey),
    byPool: poolTotals(priced, options.quoteAssets),
    swapsWithoutMarketPrice: results.filter((result) => result.status === "no_market_price").length,
    swapsWithUnreliableMarketPrice: results.filter((result) => result.status === "unreliable_market_price").length,
    unreliableNetworkFee: unreliableFee(results),
    networkFeeParts: feeParts(priced),
    unreliableTotalCost: unreliableCost(results),
    swapsWithInvalidAmount: results.filter((result) => result.status === "invalid_amount").length,
    swapsMultiplierNotRead: results.filter((result) => result.status === "multiplier_not_read").length,
    mintsMultiplierNotRead: new Set(
      results.flatMap((result) => (result.status === "multiplier_not_read" ? result.mints : [])),
    ).size,
    swapsBudgetExhausted: results.filter((result) => result.status === "budget_exhausted").length,
    swapsWithoutNetworkFee: priced.filter((row) => row.networkFee.status === "unavailable").length,
    swapsNetworkFeeRpcLimited: priced.filter(
      (row) => row.networkFee.status === "unavailable" && row.networkFee.reason === "rpc_limited",
    ).length,
    transactionsNetworkFeeRpcLimited: new Set(
      results.filter((result) => result.swap.networkFeeRpcLimited).map((result) => result.swap.txSignature),
    ).size,
    excludedAnomalous: options.excludedAnomalous,
  };
}
