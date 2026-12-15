import type { MinuteCandle } from "@/lib/shared/market/candle";
import { expect } from "vitest";
import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { candle, MINUTE } from "@/tests/support/report-helpers";
import type { BacktestInput, NewsInput, Rule, TradeResult } from "@/lib/headline/types";

export { MINUTE };

export const POOL = { address: "Pool1111111111111111111111111111111111111111", liquidityUsd: "1998000" };

/** Size 1000 in a pool of 1998000: 2 x 1000 / 2000000 = 0.1% impact per leg, 1 USD. 5000 lamports at 200 USD = 0.001 USD. */
export const RULE: Rule = {
  token: "TokenA11111111111111111111111111111111111111",
  side: "buy",
  minImportance: 50,
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: 10,
  maxCostBps: "25",
};

export const COST_TOTAL_USD = "2.002";
export const COST_TOTAL_BPS = "20.02";

/** One candle per minute from MINUTE, `minutes` of them. `prices` sets the open of a minute index; the rest open at 1. */
export function minuteCandles(minutes: number, prices: Record<number, string> = {}): MinuteCandle[] {
  return Array.from({ length: minutes }, (_, index) => {
    const price = prices[index] ?? "1";
    return candle(MINUTE + index * 60, price, price);
  });
}

export function news(id: string, ingestedAt: number, overrides: Partial<NewsInput> = {}): NewsInput {
  return { id, ingestedAt, importanceScore: 80, late: false, ...overrides };
}

export function input(overrides: Partial<BacktestInput> = {}): BacktestInput {
  return {
    rule: RULE,
    news: [],
    pool: POOL,
    candles: minuteCandles(120),
    cost: { networkFeeLamports: 5000, solPriceUsd: "200", quotedImpact: null },
    maxGapMinutes: 5,
    edgeMinSample: 10,
    ...overrides,
  };
}

/** The impact of a swap worked out from the pool sides, not from the closed form the engine uses: out = R x S / (R + S). */
export function impactUsdFromReserves(sizeUsd: string, liquidityUsd: string): string {
  const side = parseDecimal(liquidityUsd).div(2);
  const size = parseDecimal(sizeUsd);
  return toDecimalString(size.minus(side.times(size).div(side.plus(size))));
}

/** Realised cost of a trade in `POOL` whose exit sells `exitSizeUsd`: both impacts and two network fees of 0.001. */
export function realisedUsd(exitSizeUsd: string): string {
  const entry = parseDecimal(impactUsdFromReserves(RULE.sizeUsd, POOL.liquidityUsd));
  const exit = parseDecimal(impactUsdFromReserves(exitSizeUsd, POOL.liquidityUsd));
  return toDecimalString(entry.plus(exit).plus(new Money("0.002")));
}

const TOLERANCE = new Money("1e-40");

/** Two routes to the same quotient round in the 60th digit; money figures are compared to 40 places. */
export function closeTo(actual: string, expected: string): boolean {
  return parseDecimal(actual).minus(parseDecimal(expected)).abs().lt(TOLERANCE);
}

export const at = (minute: number, seconds = 0) => MINUTE + minute * 60 + seconds;

export function only<T extends TradeResult["status"]>(trades: TradeResult[], status: T): TradeResult & { status: T } {
  const found = trades.filter((trade) => trade.status === status);
  expect(found).toHaveLength(1);
  return found[0] as TradeResult & { status: T };
}
