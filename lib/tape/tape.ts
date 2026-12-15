import "server-only";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { offeredTokens } from "@/lib/headline/ingest/news-profile";
import type { Provenance } from "@/lib/shared/provenance";
import { poolRuleOf } from "@/lib/spot/env";
import { mainPool } from "@/lib/spot/pools/main-pool";
import { tokenPriceUsd, tokenSide } from "@/lib/spot/pools/pools";
import { POOLS_SOURCE } from "@/lib/spot/read";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { inBackground } from "@/lib/shared/async/warm-queue";

/** One token of the ticker tape: its price in its main pool and that pool's 24 hour change. */
export type TapeItem = {
  mint: string;
  symbol: string;
  imageUrl: string | undefined;
  priceUsd: string;
  /** Percent over 24 hours ("0.2" is 0.2%). Null when Coingecko gives none, or the token is the quote side of its pool. */
  changePercent: string | null;
};

/** The tape a page shows, with where its prices come from and when they were read. Null provenance: no item. */
export type Tape = { items: TapeItem[]; provenance: Provenance | null };

/** A tape as read: the items and the oldest and newest Coingecko times of the pools answers behind them. */
type TapeRead = { items: TapeItem[]; upstreamReadAt: Date | null; newestReadAt: Date | null };

const KEPT_TAPES = 1;

let kept: TtlCache<TapeRead> | undefined;
/** The last tape read: what every page gets while a newer one is read. */
let lastTape: TapeRead | undefined;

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

function buildTape(config: AppConfig): Promise<TapeRead> {
  kept ??= new TtlCache<TapeRead>(config.coingecko.cacheSeconds * MS_PER_SECOND, 0, KEPT_TAPES);
  return kept.get("tape", async () => {
    const mints = [...new Set([config.solMint, ...(await offeredTokens(config))])];
    const { value, upstreamReadAt, newestReadAt } = await collectReadTime(() =>
      Promise.all(mints.map((mint) => tapeItem(mint, config).catch(() => null))),
    );
    lastTape = { items: value.filter((item) => item !== null), upstreamReadAt, newestReadAt };
    return lastTape;
  });
}

/** The provenance is built when the tape is served, so its served time is the page's and not the time of the read. */
async function served(read: TapeRead | undefined, config: AppConfig): Promise<Tape> {
  if (read === undefined || read.items.length === 0) return { items: [], provenance: null };
  const provenance = await coingeckoProvenance(
    config,
    POOLS_SOURCE,
    new Date(),
    read.upstreamReadAt,
    read.newestReadAt,
  );
  return { items: read.items, provenance };
}

/**
 * The tokens this app trades and backtests (SOL and the suggested tokens), each priced in its main pool: the pools
 * answers the screens already read, kept for `COINGECKO_CACHE_SECONDS`. A page never waits on the tape: it gets the last
 * tape read (none before the first read), and an expired one is read again in the background queue. Demo mode reads
 * recorded files, so its first tape is read in place. A token that cannot be read is left out.
 */
export async function readTape(config: AppConfig = getConfig()): Promise<Tape> {
  if (config.demoMode && lastTape === undefined) return served(await buildTape(config), config);
  if (kept?.peek("tape") === undefined) {
    inBackground(config.headline.warmConcurrency, () => buildTape(config)).catch(() => undefined);
  }
  return served(lastTape, config);
}
