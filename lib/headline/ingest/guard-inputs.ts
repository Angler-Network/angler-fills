import "server-only";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { getTokenPrices } from "@/lib/coingecko/endpoints/token-price";
import { type AppConfig, getConfig } from "@/lib/config/config";
import type { GuardInputs } from "@/lib/headline/arm/api";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import { readMainPool } from "@/lib/pretrade/market";
import { deepestPool } from "@/lib/spot/pools/main-pool";
import type { Provenance } from "@/lib/shared/provenance";
import { USDC } from "@/lib/solana/tokens";
import { armCaches, getUnlessLimited, refreshUnlessLimited } from "../arm/poll/arm-cache";

/**
 * The pool and the prices are two reads, and the prices may not have been read (demo mode has no recording of them, or
 * the read failed). The line names the prices only when a price was read, and its time is the older of the two reads.
 */
function guardProvenance(pool: Provenance, pricesRead: boolean, pricesReadAt: Date | null): Provenance {
  if (!pricesRead) return pool;
  const older = pricesReadAt !== null && pool.mode === "live" && pricesReadAt.getTime() < Date.parse(pool.readAt);
  return {
    ...pool,
    source: "token pools + token prices",
    endpoint: `${pool.endpoint}, /onchain/simple/networks/{network}/token_price/{addresses}`,
    readAt: older ? pricesReadAt.toISOString() : pool.readAt,
  };
}

/**
 * The token's default pool (the swap card's, the backtest's), the share that makes a trade thin, and the prices of USDC
 * and SOL. The prices are optional: when Coingecko does not answer (in demo mode no recording holds this pair), the
 * guard counts USDC at par and leaves the network fee out in demo mode, and blocks the trade otherwise. The pool is not
 * optional. Kept per token for `COINGECKO_CACHE_SECONDS`, except a refusal by the site-wide limit.
 */
export function readGuardInputs(
  token: string,
  config: AppConfig = getConfig(),
  now = new Date(),
): Promise<GuardInputs> {
  return getUnlessLimited(armCaches(config).guards, token, () => readUncached(token, config, now));
}

/** Reads the token's guard inputs again while the kept ones are still served, so a replay of a kept-warm rule does not wait on them. */
export function refreshGuardInputs(token: string, config: AppConfig = getConfig()): Promise<GuardInputs> {
  return refreshUnlessLimited(armCaches(config).guards, token, () => readUncached(token, config, new Date()));
}

async function readUncached(token: string, config: AppConfig, now: Date): Promise<GuardInputs> {
  const main = await readMainPool(token, config, now);
  // The same pools answer as the main pool's read, served from the client's cache.
  const deepest = deepestPool(
    await tokenPools({ tokenAddress: token }, config),
    token,
    config.spot.maxLiquidityToVolume,
  );
  const { value: prices, upstreamReadAt } = await collectReadTime((): Promise<Record<string, string>> =>
    getTokenPrices([USDC.mint, config.solMint], config).catch((error: unknown) => {
      // A rate limit says nothing about the prices: the guard would block a good match as a cost problem.
      if (error instanceof CoingeckoError && error.kind !== "rate_limit") return {};
      throw error;
    }),
  );
  const payPriceUsd = prices[USDC.mint] ?? null;
  const solPriceUsd = prices[config.solMint] ?? null;
  return {
    ...main,
    provenance: guardProvenance(main.provenance, payPriceUsd !== null || solPriceUsd !== null, upstreamReadAt),
    costPool:
      deepest === undefined
        ? null
        : {
            address: deepest.address,
            name: deepest.name,
            dex: deepest.dex?.name ?? null,
            reserveInUsd: deepest.reserveInUsd,
          },
    networkFeeLamports: config.networkFeeEstimateLamports,
    quoteReferenceUsd: config.quoteReferenceUsd,
    payPriceUsd,
    solPriceUsd,
  };
}
