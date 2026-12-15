import "server-only";
import type { Metadata } from "next";
import { poolRuleOf } from "@/lib/spot/env";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { isCoingeckoNotFound } from "@/lib/coingecko/get-or-null";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { readTime } from "@/lib/coingecko/provenance";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { readLanding } from "@/lib/landing/read";
import { peekCachedReport } from "@/lib/report/ingest/cache/report-cache";
import { mainPool } from "@/lib/spot/pools/main-pool";
import { tokenSide } from "@/lib/spot/pools/pools";
import { getSellTokens } from "@/lib/solana/tokens";
import { canonicalPath, ogImagePath, type PageTarget } from "./page-target";
import {
  headlineMeta,
  landingMeta,
  type PageMeta,
  reportEntryMeta,
  reportMeta,
  type SwapFacts,
  SITE_NAME,
  swapMeta,
} from "./page-texts";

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

/** The size of a link preview image that the large-card layouts of the networks and chat apps ask for. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/**
 * The head of a page: its title and description, the canonical link and the preview image, for the Open Graph and the
 * `summary_large_image` card. Relative paths resolve against `metadataBase`, the address of this deployment.
 */
export async function pageMetadata(target: PageTarget): Promise<Metadata> {
  const config = getConfig();
  const { title, heading, description, figure } = await readPageMeta(target, config);
  const path = canonicalPath(target);
  const images = [
    { url: ogImagePath(target), ...OG_IMAGE_SIZE, alt: figure === null ? heading : `${heading}. ${figure}` },
  ];
  return {
    metadataBase: new URL(config.publicAppUrl),
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, type: "website", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
