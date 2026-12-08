import "server-only";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { getTokenPrices } from "@/lib/coingecko/token-price";
import { type AppConfig, getConfig } from "@/lib/config";
import type { GuardInputs } from "@/lib/headline/arm/api";
import { readMainPool } from "@/lib/pretrade/market";
import { USDC } from "@/lib/solana/tokens";

/**
 * The token's default pool (the swap card's, the backtest's), the share that makes a trade thin, and the prices of USDC
 * and SOL. The prices are optional: when Coingecko does not answer (in demo mode no recording holds this pair), the
 * guard counts USDC at par and leaves the network fee out, and its numbers say so. The pool is not optional.
 */
export async function readGuardInputs(
  token: string,
  config: AppConfig = getConfig(),
  now = new Date(),
): Promise<GuardInputs> {
  const main = await readMainPool(token, config, now);
  const prices: Record<string, string> = await getTokenPrices([USDC.mint, config.solMint], config).catch(
    (error: unknown) => {
      if (error instanceof CoingeckoError) return {};
      throw error;
    },
  );
  return {
    ...main,
    networkFeeLamports: config.networkFeeEstimateLamports,
    payPriceUsd: prices[USDC.mint] ?? null,
    solPriceUsd: prices[config.solMint] ?? null,
  };
}
