import type { MinuteCandle } from "@/lib/shared/market/candle";
import type { SwapCostParams } from "@/lib/shared/market/swap-cost";
import type { Swap, SwapMarketData } from "@/lib/report/types";

export const MINUTE = Date.UTC(2026, 11, 8, 12, 0, 0) / 1000;

export const PARAMS: SwapCostParams = {
  marketPriceMaxGapMinutes: 15,
  thinLiquidityTradeShare: "0.01",
  maxPriceDeviationBps: 1000,
};

export const USDC = "USDC1111111111111111111111111111111111111111";
export const TOKEN_A = "TokenA11111111111111111111111111111111111111";
export const TOKEN_B = "TokenB11111111111111111111111111111111111111";

export function candle(timestamp: number, open: string, close: string): MinuteCandle {
  return { timestamp, open, high: open, low: open, close };
}

/** A previous-minute candle for the swaps in these tests: `close` is the benchmark. */
export function prevCandle(close: string): MinuteCandle[] {
  return [candle(MINUTE - 60, close, close)];
}

export const SOL_POOL = { address: "SolPool1111111111111111111111111111111111111", name: "SOL / USDC" };

export function swap(overrides: Partial<Swap> = {}): Swap {
  return {
    txSignature: "sig-1",
    poolAddress: "pool-1",
    dex: "orca",
    timestamp: MINUTE + 30,
    sold: { address: USDC, amount: "100" },
    bought: { address: TOKEN_A, amount: "0.5" },
    executedSoldPriceUsd: null,
    executedBoughtPriceUsd: null,
    networkFeeLamports: "5000",
    networkFeeParts: null,
    networkFeeRpcLimited: false,
    networkFeeCountedOnAnotherSwap: false,
    ...overrides,
  };
}

export function marketData(overrides: Partial<SwapMarketData> = {}): SwapMarketData {
  return {
    soldCandles: prevCandle("1"),
    boughtCandles: prevCandle("199.5"),
    solCandles: prevCandle("150"),
    solPool: SOL_POOL,
    poolLiquidityUsd: "1000000",
    poolTokens: [],
    ...overrides,
  };
}

/**
 * Both sides priced from the open of the swap's own minute, after a candle that ended `idleMinutes` before it: the
 * price is that old. The prices are the ones of `marketData`.
 */
export function afterIdle(idleMinutes: number, boughtPrice = "199.5"): Partial<SwapMarketData> {
  const at = (price: string) => [candle(MINUTE - (idleMinutes + 1) * 60, price, price), candle(MINUTE, price, price)];
  return { soldCandles: at("1"), boughtCandles: at(boughtPrice) };
}
