import "server-only";
import { poolRuleOf } from "@/lib/spot/env";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { collectReadTime } from "@/lib/coingecko/read-time";
import type { Pool } from "@/lib/coingecko/endpoints/pool";
import { getPoolOhlcv } from "@/lib/coingecko/endpoints/pool-ohlcv";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { mainPool, type PoolRule } from "@/lib/spot/pools/main-pool";
import { poolsHolding, tokenPriceUsd, tokenSide } from "@/lib/spot/pools/pools";
import { readScaledPricing } from "@/lib/spot/pools/scaled-pricing";
import { priceForCost } from "./scaled-price";
import type { MainPool, PricePool, TradePrices } from "./api";

/** Both reads are the token pools list: a price is the token's price in its main pool, and the main pool is the card's token's main pool. */
const POOLS_SOURCE = { source: "token pools", endpoint: "/onchain/networks/{network}/tokens/{token}/pools" };

type PricedFrom = { priceUsd: string | null; pool: Pool | null };

/** The price of the token in its main pool (the chart's, the backtest's) and that pool. */
function poolPrice(pools: readonly Pool[], mint: string, rule: PoolRule): PricedFrom {
  const { pool } = mainPool(pools, mint, rule);
  const priceUsd = pool === undefined ? null : tokenPriceUsd(pool, mint);
  return pool === undefined || priceUsd === null ? { priceUsd: null, pool: null } : { priceUsd, pool };
}

/**
 * The start of the pool's newest minute candle, the time of its last trade. It is the request of the spot chart's 1m
 * candles, so the demo has it recorded and a live read shares the chart's cache. A pool whose candles cannot be read
 * has no age, and the card says so: the price itself still comes from the pool list.
 */
async function newestCandleTime(pool: Pool, mint: string, config: AppConfig): Promise<number | null> {
  try {
    const { candles } = await getPoolOhlcv(
      { poolAddress: pool.address, timeframe: "minute", token: tokenSide(pool, mint) },
      config,
    );
    return candles.at(-1)?.time ?? null;
  } catch {
    return null;
  }
}

async function pricePool(from: PricedFrom, mint: string, config: AppConfig): Promise<PricePool | null> {
  const { pool } = from;
  if (pool === null) return null;
  return {
    address: pool.address,
    name: pool.name,
    dex: pool.dex?.name ?? null,
    newestCandleTime: await newestCandleTime(pool, mint, config),
  };
}

/**
 * The input token, the output token and SOL priced the way the spot screen prices a token: the price in its default
 * pool. The cost compares the quote with these, so both sides of the trade come from one source and one read. Coingecko's
 * aggregate token price is a different source: it priced SOL 2.2% under the SOL pools and showed a normal trade as a gain.
 */
export async function readTradePrices(
  inputMint: string,
  outputMint: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<TradePrices> {
  const mints = [...new Set([inputMint, outputMint, config.solMint])];
  const [{ value: poolLists, upstreamReadAt }, inputPricing, outputPricing] = await Promise.all([
    collectReadTime(() => Promise.all(mints.map((token) => tokenPools({ tokenAddress: token }, config)))),
    readScaledPricing(inputMint, config),
    readScaledPricing(outputMint, config),
  ]);
  const priced = new Map(
    mints.map((mint, index) => [
      mint,
      poolPrice(
        config.quoteAssetAddresses.includes(mint) ? poolsHolding(poolLists, mint) : (poolLists[index] ?? []),
        mint,
        // A quote asset (USDC, SOL) is priced against another quote asset, on either side: its deep pools list it second.
        poolRuleOf(config.spot, config.quoteAssetAddresses.includes(mint) ? config.quoteAssetAddresses : undefined),
      ),
    ]),
  );
  const from = (mint: string): PricedFrom => priced.get(mint) ?? { priceUsd: null, pool: null };
  const seconds = Math.floor(now.getTime() / MS_PER_SECOND);
  const { unitTolerancePercent } = config.scaledUi;
  const input = priceForCost(inputMint, from(inputMint).priceUsd, inputPricing, unitTolerancePercent, seconds);
  const output = priceForCost(outputMint, from(outputMint).priceUsd, outputPricing, unitTolerancePercent, seconds);
  const ages = new Map(
    await Promise.all(mints.map(async (mint) => [mint, await pricePool(from(mint), mint, config)] as const)),
  );
  return {
    provenance: await coingeckoProvenance(config, POOLS_SOURCE, now, upstreamReadAt),
    pricePools: {
      input: ages.get(inputMint) ?? null,
      output: ages.get(outputMint) ?? null,
      sol: ages.get(config.solMint) ?? null,
    },
    inputPriceUsd: input.priceUsd,
    outputPriceUsd: output.priceUsd,
    ...(input.scaledUi && { inputScaledUi: input.scaledUi }),
    ...(output.scaledUi && { outputScaledUi: output.scaledUi }),
    solPriceUsd: from(config.solMint).priceUsd,
    networkFeeEstimateLamports: config.networkFeeEstimateLamports,
  };
}

/** The main pool of the token, by the one rule of `rankPools`: the chart, the backtest and this card name the same pool. */
export async function readMainPool(
  token: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<MainPool> {
  const { value: pools, upstreamReadAt } = await collectReadTime(() => tokenPools({ tokenAddress: token }, config));
  const main = mainPool(pools, token, poolRuleOf(config.spot)).pool;
  return {
    provenance: await coingeckoProvenance(config, POOLS_SOURCE, now, upstreamReadAt),
    thinLiquidityTradeShare: config.thinLiquidityTradeShare,
    pool:
      main === undefined
        ? null
        : { address: main.address, name: main.name, dex: main.dex?.name ?? null, reserveInUsd: main.reserveInUsd },
  };
}
