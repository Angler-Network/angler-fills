import "server-only";
import { readTime } from "@/lib/coingecko/provenance";
import { getTokenPrices } from "@/lib/coingecko/token-price";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { type AppConfig, getConfig } from "@/lib/config";
import { defaultPool } from "@/lib/spot/pools";
import type { MainPool, TradePrices } from "./api";

/** One Coingecko call for the input token, the output token and SOL. The set is sorted, so it names one fixture. */
export async function readTradePrices(
  inputMint: string,
  outputMint: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<TradePrices> {
  const prices = await getTokenPrices([inputMint, outputMint, config.solMint], config);
  return {
    asOf: await readTime(config, now),
    inputPriceUsd: prices[inputMint] ?? null,
    outputPriceUsd: prices[outputMint] ?? null,
    solPriceUsd: prices[config.solMint] ?? null,
    networkFeeEstimateLamports: config.networkFeeEstimateLamports,
  };
}

/** The spot screen's default pool: the first Coingecko lists (24h volume and liquidity, highest first) with a listed coin on the other side. */
export async function readMainPool(
  token: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<MainPool> {
  const pools = await tokenPools({ tokenAddress: token }, config);
  const main = defaultPool(pools, token).pool;
  return {
    asOf: await readTime(config, now),
    thinLiquidityTradeShare: config.thinLiquidityTradeShare,
    pool:
      main === undefined
        ? null
        : { address: main.address, name: main.name, dex: main.dex?.name ?? null, reserveInUsd: main.reserveInUsd },
  };
}
