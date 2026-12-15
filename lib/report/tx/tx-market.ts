import "server-only";
import { reportWalletTradesRequest, type WalletWindow } from "@/lib/coingecko/endpoints/report-requests";
import { type WalletTrade, walletTradesSchema } from "@/lib/coingecko/endpoints/wallet-trades";
import type { AppConfig } from "@/lib/config/config";
import { parseDecimal } from "@/lib/shared/money";
import type { NetworkFeeRead } from "@/lib/solana/transaction/network-fee-read";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/shared/time";
import { marketPlan, type MarketPlan, readSwapMarketData } from "../ingest/market/market-data";
import { readWalletTrades } from "../ingest/read-trades";
import { reportWindow } from "../ingest/report-window";
import { cachedGet, type ReadCache } from "../ingest/cache/request-cache";
import { toSwap } from "../ingest/swap-mapper";
import type { SwapMarketData } from "../types";

/** Minutes read on each side of the block's minute: Coingecko's window is in whole minutes. */
const TRADES_WINDOW_MARGIN_MINUTES = 1;
const ISO_MINUTE_LENGTH = "YYYY-MM-DDTHH:MM".length;

/** A pool that gave the price of one side of the swap. */
export type PricingPool = { address: string; dex: string };

export type TxMarket = {
  /** The market data `computeSwapCost` reads, built from the pools of the transaction's trades. */
  market: SwapMarketData;
  /** The pool of the trade out of the sold token and of the trade into the bought token; null when Coingecko lists none. */
  pools: { sold: PricingPool | null; bought: PricingPool | null };
  /** Coingecko lists trades of this transaction for the signer. */
  listed: boolean;
};

/**
 * Demo mode reads the window the fixtures were recorded for, because the window is part of the request that names a
 * fixture. Live, the minutes around the block, one page that holds the transaction's trades; Coingecko refuses a window
 * that ends in the future, so it ends at `now` at the latest.
 */
async function tradesWindow(config: AppConfig, blockTime: number, now: Date): Promise<WalletWindow> {
  if (config.demoMode) return reportWindow(config, now);
  const minute = (ms: number) => new Date(ms).toISOString().slice(0, ISO_MINUTE_LENGTH);
  const at = (offsetMinutes: number) => (blockTime + offsetMinutes * SECONDS_PER_MINUTE) * MS_PER_SECOND;
  return {
    from: minute(at(-TRADES_WINDOW_MARGIN_MINUTES)),
    to: minute(Math.min(at(TRADES_WINDOW_MARGIN_MINUTES + 1), now.getTime())),
  };
}

/** The trade of the side with the largest amount of the token: where most of a split route went. */
function largest(trades: readonly WalletTrade[], amountOf: (trade: WalletTrade) => string): WalletTrade | undefined {
  return trades.reduce<WalletTrade | undefined>(
    (best, trade) =>
      best === undefined || parseDecimal(amountOf(trade)).gt(parseDecimal(amountOf(best))) ? trade : best,
    undefined,
  );
}

/** The thinner of the two pools: a route is as deep as its thinnest pool. Null when neither is known. */
function thinner(a: string | null | undefined, b: string | null | undefined): string | null {
  const known = [a, b].filter((value): value is string => value !== null && value !== undefined);
  if (known.length === 0) return null;
  return known.reduce((min, value) => (parseDecimal(value).lt(parseDecimal(min)) ? value : min));
}

const NO_MARKET: SwapMarketData = {
  soldCandles: [],
  boughtCandles: [],
  solCandles: [],
  solPool: null,
  poolLiquidityUsd: null,
  poolTokens: [],
};

type TxSides = { signer: string; signature: string; blockTime: number; sold: string; bought: string; lamports: string };

/**
 * The market data of one transaction's swap, read the way the wallet report reads it. The signer's trades come from
 * Coingecko wallet trades; the sold token is priced in the pool of its trade out of it, the bought token in the pool of
 * its trade into it (the same pool for a swap through one pool), each with `readSwapMarketData` on the report's candle
 * plan. In demo mode the plan covers every recorded trade of the window, so the requests are the recorded ones.
 */
export async function readTxMarket(sides: TxSides, config: AppConfig, cache: ReadCache, now: Date): Promise<TxMarket> {
  const window = await tradesWindow(config, sides.blockTime, now);
  const read = await readWalletTrades(
    (cursor) =>
      cachedGet(
        cache,
        reportWalletTradesRequest(config.coingecko.network, {
          address: sides.signer,
          window,
          includeAnomalous: true,
          cursor,
        }),
        walletTradesSchema,
        config,
      ),
    config.report.maxTrades,
  );
  const fee: NetworkFeeRead = { status: "read", lamports: sides.lamports, tokenChanges: [], signatureCount: null };
  const plan: MarketPlan = marketPlan(
    read.trades.map((trade) => toSwap(trade, fee)),
    config.marketPriceMaxGapMinutes,
  );
  const ofTx = read.trades.filter((trade) => trade.txHash === sides.signature);
  const soldTrade = largest(
    ofTx.filter((trade) => trade.fromTokenAddress === sides.sold),
    (trade) => trade.fromTokenAmount,
  );
  const boughtTrade = largest(
    ofTx.filter((trade) => trade.toTokenAddress === sides.bought),
    (trade) => trade.toTokenAmount,
  );
  const dataOf = (trade: WalletTrade | undefined) =>
    trade === undefined ? Promise.resolve(NO_MARKET) : readSwapMarketData(toSwap(trade, fee), plan, config, cache);
  const soldData = await dataOf(soldTrade);
  const boughtData = boughtTrade === soldTrade ? soldData : await dataOf(boughtTrade);
  const solSide = soldData.solPool !== null ? soldData : boughtData;
  const poolOf = (trade: WalletTrade | undefined): PricingPool | null =>
    trade === undefined ? null : { address: trade.poolAddress, dex: trade.poolDex };
  return {
    market: {
      soldCandles: soldData.soldCandles,
      boughtCandles: boughtData.boughtCandles,
      solCandles: solSide.solCandles,
      solPool: solSide.solPool,
      poolLiquidityUsd: thinner(
        soldTrade === undefined ? undefined : soldData.poolLiquidityUsd,
        boughtTrade === undefined ? undefined : boughtData.poolLiquidityUsd,
      ),
      poolTokens: [...soldData.poolTokens, ...boughtData.poolTokens],
    },
    pools: { sold: poolOf(soldTrade), bought: poolOf(boughtTrade) },
    listed: ofTx.length > 0,
  };
}
