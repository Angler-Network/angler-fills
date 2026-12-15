import { computeSwapCost } from "@/lib/shared/market/swap-cost";
import { computeTotals } from "@/lib/report/math/totals";
import { PARAMS, SOL_POOL, TOKEN_A, TOKEN_B, USDC, candle, swap } from "./report-helpers";
import type { Swap, SwapMarketData } from "@/lib/report/types";
import { minuteStart } from "@/lib/shared/market/market-price";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { sampleLatency } from "./latency-sample";

const SAMPLE_WALLET = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const DAY = 86_400;
const NOON = Date.UTC(2026, 11, 8, 12, 0, 30) / 1000;

function prev(timestamp: number, close: string) {
  return [candle(minuteStart(timestamp) - 60, close, close)];
}

function market(timestamp: number, sold: string, bought: string, overrides: Partial<SwapMarketData> = {}) {
  return {
    soldCandles: prev(timestamp, sold),
    boughtCandles: prev(timestamp, bought),
    solCandles: prev(timestamp, "150"),
    solPool: SOL_POOL,
    poolLiquidityUsd: "1000000",
    poolTokens: [],
    ...overrides,
  } satisfies SwapMarketData;
}

function row(swapOverrides: Partial<Swap>, sold: string, bought: string, overrides: Partial<SwapMarketData> = {}) {
  const made = swap(swapOverrides);
  return computeSwapCost(made, market(made.timestamp, sold, bought, overrides), PARAMS);
}

/** A report built with the real cost math, so the sample stays consistent with the formulas. */
export function sampleReport(): WalletReport {
  const rows = [
    row({ txSignature: "sig-small-buy", timestamp: NOON }, "1", "199.5"),
    row(
      {
        txSignature: "sig-thin-sell",
        timestamp: NOON - DAY,
        dex: "raydium",
        sold: { address: TOKEN_A, amount: "2" },
        bought: { address: USDC, amount: "390" },
      },
      "200",
      "1",
      { poolLiquidityUsd: "20000" },
    ),
    row(
      {
        txSignature: "sig-small-buy",
        timestamp: NOON,
        dex: "raydium",
        sold: { address: USDC, amount: "20" },
        bought: { address: TOKEN_A, amount: "0.1" },
        networkFeeCountedOnAnotherSwap: true,
      },
      "1",
      "199.5",
    ),
    row(
      {
        txSignature: "sig-no-fee",
        timestamp: NOON - DAY,
        sold: { address: USDC, amount: "50" },
        bought: { address: TOKEN_B, amount: "1000" },
        networkFeeLamports: null,
      },
      "1",
      "0.0498",
    ),
    computeSwapCost(
      swap({ txSignature: "sig-no-price", timestamp: NOON - 2 * DAY }),
      market(NOON, "1", "1", { soldCandles: [] }),
      PARAMS,
    ),
    row({ txSignature: "sig-invalid", timestamp: NOON - 2 * DAY, sold: { address: USDC, amount: "0" } }, "1", "199.5"),
    row(
      {
        txSignature: "sig-gain",
        timestamp: NOON - 2 * DAY,
        dex: "raydium",
        bought: { address: TOKEN_A, amount: "0.51" },
      },
      "1",
      "199.5",
      { poolLiquidityUsd: null },
    ),
  ];
  return {
    wallet: SAMPLE_WALLET,
    network: "solana",
    mode: "demo",
    window: { from: "2026-11-09T12:00", to: "2026-12-08T12:00" },
    costLevels: { mediumBps: 50, highBps: 150 },
    dataAsOf: "2026-12-08T12:00:00.000Z",
    provenance: {
      coingecko: {
        source: "wallet trades + pool OHLCV + pools",
        endpoint: "/onchain/networks/solana/wallets/{wallet}/trades",
        readAt: "2026-12-08T12:00:00.000Z",
        mode: "demo",
        cacheSeconds: null,
      },
      solana: {
        source: "RPC getTransaction",
        endpoint: "getTransaction: meta.fee",
        readAt: "2026-12-08T12:00:00.000Z",
        mode: "demo",
        cacheSeconds: null,
      },
      angler: {
        source: "news /v1/news",
        endpoint: "/v1/news",
        readAt: "2026-12-08T12:00:00.000Z",
        mode: "demo",
        cacheSeconds: null,
      },
    },
    counts: { tradesRead: rows.length + 1, swaps: rows.length, truncated: false, coingeckoCalls: 12 },
    feesFilling: false,
    rows,
    totals: computeTotals(rows, { quoteAssets: new Set([USDC]), excludedAnomalous: 1 }),
    tokenSymbols: { [TOKEN_A]: "AAA" },
    latency: sampleLatency(rows),
    sources: {
      marketPrice: {
        provider: "coingecko",
        endpoint: "/onchain/networks/solana/pools/{pool}/ohlcv/minute?token={base|quote}&currency=usd",
        note: "Minute candles of the pool the swap went through, for each side of the trade. Close of the last full minute before the swap.",
      },
      solPrice: {
        provider: "coingecko",
        endpoint: `/onchain/networks/solana/pools/${SOL_POOL.address}/ohlcv/minute?token={SOL mint}&currency=usd`,
        note: "Minute candles of the SOL side of SOL / USDC. A swap uses the first of the qualifying pools on the first page of the SOL token's pools (other token a quote asset with a listed coin), ranked by reserve_in_usd, that has a candle within the gap limit of the swap (up to 2 pools, best first). Each row names the pool it used. Prices the network fee.",
      },
      networkFee: {
        provider: "solana",
        endpoint: "getTransaction: meta.fee",
        note: "Lamports the transaction paid, counted once per transaction.",
      },
      poolLiquidity: {
        provider: "coingecko",
        endpoint: "/onchain/networks/solana/pools/{pool}",
        note: "reserve_in_usd as read at the Coingecko read time shown with the figures. It is the current liquidity of the pool, not its liquidity at the swap's time.",
      },
      executedPrice: {
        provider: "coingecko",
        endpoint: "/onchain/networks/solana/wallets/{wallet}/trades",
        note: "price_from_in_usd and price_to_in_usd of the trade. Shown only, never used as the market price.",
      },
      publicationPrice: {
        provider: "coingecko",
        endpoint: "/onchain/networks/solana/pools/{pool}/ohlcv/minute?token={traded token}&currency=usd",
        note: "Open of the first candle that opens at or after the article's published_at.",
      },
      news: {
        provider: "angler",
        endpoint: "/v1/news?coin={symbol}&from={window start}&to={window end}&limit=200",
        note: "Items that name the token's coin, not late, ingested before the swap.",
      },
    },
  };
}
