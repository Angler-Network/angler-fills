import "server-only";
import { fromBaseUnits, toBaseUnits } from "@/lib/shared/base-units";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { fetchQuote } from "@/lib/jupiter/client";
import { Money } from "@/lib/shared/money";
import { getMintInfo, NotAMintError } from "@/lib/solana/mint";
import { multiplierAt, type ScaledUi } from "@/lib/solana/scaled-ui/scaled-ui";
import type { PoolPricing } from "@/lib/solana/scaled-ui/scaled-unit";
import { USDC } from "@/lib/solana/tokens";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";

const CACHE_MAX_MINTS = 200;

/** The mint is scaled and its multiplier is not 1, but no quote gave the anchor. Thrown, so the cache does not keep it as a read. */
class AnchorNotRead extends Error {
  constructor(readonly scaledUi: ScaledUi) {
    super("no price anchor");
  }
}

/** USD per raw token: the USDC of the quote over the raw tokens it buys. USDC is the dollar token, as the rest of the app counts it. */
async function rawPriceOf(mint: string, decimals: number, config: AppConfig): Promise<string> {
  const amount = toBaseUnits(String(config.scaledUi.anchorUsdc), USDC.decimals);
  if (amount === null) throw new Error("invalid anchor amount");
  const quote = await fetchQuote({ inputMint: USDC.mint, outputMint: mint, amount });
  const raw = fromBaseUnits(quote.outAmount, decimals);
  if (!new Money(raw).gt(0)) throw new Error("empty quote");
  return new Money(config.scaledUi.anchorUsdc).div(raw).toFixed();
}

let cache: TtlCache<PoolPricing | null> | undefined;

/** Null for a mint without the extension. Throws when the mint cannot be read, and `AnchorNotRead` when only the quote fails. */
async function read(mint: string, config: AppConfig): Promise<PoolPricing | null> {
  let info;
  try {
    info = await getMintInfo(mint, config);
  } catch (error) {
    if (error instanceof NotAMintError) return null;
    throw error;
  }
  if (info.scaledUi === null) return null;
  const multiplier = multiplierAt(info.scaledUi, Math.floor(Date.now() / MS_PER_SECOND));
  if (new Money(multiplier).eq(1)) return { scaledUi: info.scaledUi, rawPriceUsd: null };
  try {
    return { scaledUi: info.scaledUi, rawPriceUsd: await rawPriceOf(mint, info.decimals, config) };
  } catch {
    throw new AnchorNotRead(info.scaledUi);
  }
}

/**
 * The extension of a scaled UI amount token and the price per raw token that decides the unit of Coingecko's prices (see
 * `classifyPriceUnit`): one `getAccountInfo` and, for a multiplier other than 1, one Jupiter quote, kept for
 * `SCALED_UI_CACHE_SECONDS`. Null when the token is not scaled, and also when its mint cannot be read: nothing is shown for
 * it then, and callers read it in parallel with their Coingecko call. A failed read (the mint, or the quote of a scaled
 * mint, which keeps `rawPriceUsd` null) is kept only `SCALED_UI_FAILURE_CACHE_SECONDS`, so a dead RPC does not slow every
 * request and a failed quote does not switch off the cost of the mint for the whole life of a good read.
 */
export async function readScaledPricing(mint: string, config: AppConfig = getConfig()): Promise<PoolPricing | null> {
  if (config.demoMode || config.quoteAssetAddresses.includes(mint)) return null;
  const { cacheSeconds, failureCacheSeconds } = config.scaledUi;
  cache ??= new TtlCache<PoolPricing | null>(
    cacheSeconds * MS_PER_SECOND,
    failureCacheSeconds * MS_PER_SECOND,
    CACHE_MAX_MINTS,
  );
  try {
    return await cache.get(mint, () => read(mint, config));
  } catch (error) {
    return error instanceof AnchorNotRead ? { scaledUi: error.scaledUi, rawPriceUsd: null } : null;
  }
}
