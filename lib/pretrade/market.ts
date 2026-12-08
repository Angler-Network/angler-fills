import "server-only";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { getTokenPrices } from "@/lib/coingecko/token-price";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { type AppConfig, getConfig } from "@/lib/config";
import { MS_PER_SECOND } from "@/lib/time";
import { defaultPool } from "@/lib/spot/pools";
import { readScaledPricing } from "@/lib/spot/scaled-pricing";
import { priceForCost } from "./scaled-price";
import type { MainPool, TradePrices } from "./api";

const PRICES_SOURCE = {
  source: "CG token prices",
  endpoint: "/onchain/simple/networks/{network}/token_price/{addresses}",
};
const POOL_SOURCE = { source: "CG token pools", endpoint: "/onchain/networks/{network}/tokens/{token}/pools" };

/** One Coingecko call for the input token, the output token and SOL. The set is sorted, so it names one fixture. */
export async function readTradePrices(
  inputMint: string,
  outputMint: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<TradePrices> {
  const [{ value: prices, upstreamReadAt }, inputPricing, outputPricing] = await Promise.all([
    collectReadTime(() => getTokenPrices([inputMint, outputMint, config.solMint], config)),
    readScaledPricing(inputMint, config),
    readScaledPricing(outputMint, config),
  ]);
  const seconds = Math.floor(now.getTime() / MS_PER_SECOND);
  const { unitTolerancePercent } = config.scaledUi;
  const input = priceForCost(inputMint, prices[inputMint] ?? null, inputPricing, unitTolerancePercent, seconds);
  const output = priceForCost(outputMint, prices[outputMint] ?? null, outputPricing, unitTolerancePercent, seconds);
  return {
    provenance: await coingeckoProvenance(config, PRICES_SOURCE, now, upstreamReadAt),
    inputPriceUsd: input.priceUsd,
    outputPriceUsd: output.priceUsd,
    ...(input.scaledUi && { inputScaledUi: input.scaledUi }),
    ...(output.scaledUi && { outputScaledUi: output.scaledUi }),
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
  const { value: pools, upstreamReadAt } = await collectReadTime(() => tokenPools({ tokenAddress: token }, config));
  const main = defaultPool(pools, token).pool;
  return {
    provenance: await coingeckoProvenance(config, POOL_SOURCE, now, upstreamReadAt),
    thinLiquidityTradeShare: config.thinLiquidityTradeShare,
    pool:
      main === undefined
        ? null
        : { address: main.address, name: main.name, dex: main.dex?.name ?? null, reserveInUsd: main.reserveInUsd },
  };
}
