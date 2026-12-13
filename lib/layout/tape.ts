import "server-only";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { type AppConfig, getConfig } from "@/lib/config";
import { offeredTokens } from "@/lib/headline/ingest/news-profile";
import { poolRuleOf } from "@/lib/spot/env";
import { mainPool } from "@/lib/spot/main-pool";
import { tokenPriceUsd, tokenSide } from "@/lib/spot/pools";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import { inBackground } from "@/lib/warm-queue";

/** One token of the ticker tape: its price in its main pool and that pool's 24 hour change. */
export type TapeItem = {
  mint: string;
  symbol: string;
  imageUrl: string | undefined;
  priceUsd: string;
  /** Percent over 24 hours ("0.2" is 0.2%). Null when Coingecko gives none, or the token is the quote side of its pool. */
  changePercent: string | null;
};

const KEPT_TAPES = 1;

let kept: TtlCache<TapeItem[]> | undefined;
/** The last tape read: what every page gets while a newer one is read. */
let lastTape: TapeItem[] | undefined;

async function tapeItem(mint: string, config: AppConfig): Promise<TapeItem | null> {
  const { pool } = mainPool(await tokenPools({ tokenAddress: mint }, config), mint, poolRuleOf(config.spot));
  if (pool === undefined) return null;
  const priceUsd = tokenPriceUsd(pool, mint);
  if (priceUsd === null) return null;
  const base = tokenSide(pool, mint) === "base";
  const token = base ? pool.baseToken : pool.quoteToken;
  return {
    mint,
    symbol: token.symbol,
    imageUrl: token.imageUrl,
    priceUsd,
    changePercent: base ? (pool.priceChangeH24Percent ?? null) : null,
  };
}

function buildTape(config: AppConfig): Promise<TapeItem[]> {
  kept ??= new TtlCache<TapeItem[]>(config.coingecko.cacheSeconds * MS_PER_SECOND, 0, KEPT_TAPES);
  return kept.get("tape", async () => {
    const mints = [...new Set([config.solMint, ...(await offeredTokens(config))])];
    const items = await Promise.all(mints.map((mint) => tapeItem(mint, config).catch(() => null)));
    lastTape = items.filter((item) => item !== null);
    return lastTape;
  });
}

/**
 * The tokens this app trades and backtests (SOL and the suggested tokens), each priced in its main pool: the pools
 * answers the screens already read, kept for `COINGECKO_CACHE_SECONDS`. A page never waits on the tape: it gets the last
 * tape read (none before the first read), and an expired one is read again in the background queue. Demo mode reads
 * recorded files, so its first tape is read in place. A token that cannot be read is left out.
 */
export function readTape(config: AppConfig = getConfig()): Promise<TapeItem[]> {
  if (config.demoMode && lastTape === undefined) return buildTape(config);
  if (kept?.peek("tape") === undefined) {
    inBackground(config.headline.warmConcurrency, () => buildTape(config)).catch(() => undefined);
  }
  return Promise.resolve(lastTape ?? []);
}
