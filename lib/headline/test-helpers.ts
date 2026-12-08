import { candle, MINUTE } from "@/lib/report/test-helpers";
import type { MinuteCandle } from "@/lib/report/types";
import type { BacktestInput, NewsInput, Rule } from "./types";

export { MINUTE };

export const POOL = { address: "Pool1111111111111111111111111111111111111111", liquidityUsd: "1998000" };

/** Size 1000 in a pool of 1998000: 2 x 1000 / 2000000 = 0.1% impact per leg, 1 USD. 5000 lamports at 200 USD = 0.001 USD. */
export const RULE: Rule = {
  token: "TokenA11111111111111111111111111111111111111",
  minImportance: 50,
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
    cost: { networkFeeLamports: 5000, solPriceUsd: "200" },
    maxGapMinutes: 5,
    ...overrides,
  };
}
