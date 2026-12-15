import "server-only";
import { poolRuleOf } from "@/lib/spot/env";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { isCoingeckoNotFound } from "@/lib/coingecko/get-or-null";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { readTime } from "@/lib/coingecko/provenance";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { readLanding } from "@/lib/landing/read";
import { peekCachedReport } from "@/lib/report/ingest/report-cache";
import { mainPool } from "@/lib/spot/main-pool";
import { tokenSide } from "@/lib/spot/pools";
import { getSellTokens } from "@/lib/solana/tokens";
import type { PageTarget } from "./page-target";
import {
  headlineMeta,
  landingMeta,
  type PageMeta,
  reportEntryMeta,
  reportMeta,
  type SwapFacts,
  swapMeta,
} from "./page-meta";

/**
 * The token's symbol and the pool the swap card prices it against: the pools list the card reads, from the server's
 * cache. Null when there is none or the read fails: the head then names no token.
 */
async function readSwapFacts(mint: string, config: AppConfig): Promise<SwapFacts | null> {
  try {
    const { value: pools, upstreamReadAt } = await collectReadTime(() => tokenPools({ tokenAddress: mint }, config));
    const pool = mainPool(pools, mint, poolRuleOf(config.spot)).pool;
    if (pool === undefined) return null;
    const token = tokenSide(pool, mint) === "quote" ? pool.quoteToken : pool.baseToken;
    const sold = getSellTokens(config.solMint).find((sellToken) => sellToken.mint === mint);
    return {
      symbol: sold?.symbol ?? token.symbol,
      poolName: pool.name,
      liquidityUsd: pool.reserveInUsd,
      readAt: await readTime(config, new Date(), upstreamReadAt),
    };
  } catch (error) {
    // A token with no recording (demo mode) or no pools (CoinGecko answers 404) is the plain case, not a failure to report.
    if (!(error instanceof CoingeckoError && (error.kind === "fixture" || isCoingeckoNotFound(error)))) {
      console.error("swap page meta failed:", error instanceof Error ? error.name : "unknown");
    }
    return null;
  }
}

/**
 * What the page says about itself. A read that fails gives the page without its figure: a head is never a reason for
 * the page not to open. Live mode makes the reads the page makes (all kept in the server cache), and never builds a report.
 */
export async function readPageMeta(target: PageTarget, config: AppConfig = getConfig()): Promise<PageMeta> {
  switch (target.page) {
    case "landing":
      return landingMeta((await readLanding(config)).feature?.finding ?? null);
    case "headline":
      return headlineMeta(config.headline.newsDays);
    case "report-entry":
      return reportEntryMeta();
    case "report":
      return reportMeta(target.wallet, await peekCachedReport(target.wallet));
    case "swap":
      return swapMeta(target.token === null ? null : await readSwapFacts(target.token, config));
  }
}
