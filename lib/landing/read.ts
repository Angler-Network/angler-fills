import "server-only";
import { readDemoWallet, readExampleResults } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import { cachedBacktest } from "@/lib/headline/ingest/backtest-cache";
import type { Study } from "@/lib/headline/study/schema";
import { rulePageUrl } from "@/lib/headline/view/rule-link";
import { readMainPool, readTradePrices } from "@/lib/pretrade/market";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/report-cache";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import { defaultRule } from "./default-rule";
import { featuredRule } from "./featured";
import { type Featured, featureOf } from "./featured-rule";
import { type Audit, auditOf, auditOfExample, type Finding, findingOf, type PoolShare, poolShareOf } from "./figures";
import { type Markets, readMarkets } from "./markets";

/** The featured rule's card: its medians, what it did and its median path, all from the one backtest the rule's link opens. */
export type Feature = { finding: Finding; featured: Featured; study: Study };

export type Landing = {
  feature: Feature | null;
  swap: PoolShare | null;
  audit: Audit | null;
  /** The page's link to the featured rule: it opens the same rule and runs it, and answers from the same kept backtest. */
  ruleHref: string;
  /** The tokens the app offers, with their pool figures and their latest headline. */
  markets: Markets;
  /** The wallet the audit card opens, when there is one: the recorded demo wallet, or the first example wallet. */
  auditWallet: string | null;
};

/** The size the swap card is shown for on the landing page: one SOL. */
const SWAP_SIZE_SOL = "1";
const KEEP_FAILURE_MS = 0;
const KEPT_LANDINGS = 1;

/** The last figure of each card that was read well: a read that fails shows it again, with its own read time, not a card with no number. */
const lastGood: { feature?: Feature; swap?: PoolShare } = {};

/** A card whose read failed or has nothing to show is `null`: the page still opens, with the card and no number. */
async function orNull<T>(
  read: () => Promise<T | null>,
  kept?: { get: () => T | undefined; set: (value: T) => void },
): Promise<T | null> {
  try {
    const value = await read();
    if (value !== null) kept?.set(value);
    return value;
  } catch (error) {
    console.error("landing figure failed:", error instanceof Error ? error.name : "unknown");
    return kept?.get() ?? null;
  }
}

/** The featured rule's card. The same cache as the Headline Orders page: the card and the rule's link are one read. */
export async function readFeature(config: AppConfig): Promise<Feature | null> {
  const rule = featuredRule(config);
  const response = await cachedBacktest(rule, config);
  const finding = findingOf(response, rule);
  if (finding === null) return null;
  return { finding, featured: featureOf({ rule, response }, config.headline.minTrades), study: response.study };
}

async function readSwap(config: AppConfig): Promise<PoolShare | null> {
  const [prices, main] = await Promise.all([
    readTradePrices(config.solMint, config.defaultTokenMint, config),
    readMainPool(config.defaultTokenMint, config),
  ]);
  if (main.pool === null) return null;
  return poolShareOf({
    sizeSol: SWAP_SIZE_SOL,
    solPriceUsd: prices.solPriceUsd,
    poolName: main.pool.name,
    reserveInUsd: main.pool.reserveInUsd,
    provenance: main.provenance,
  });
}

/**
 * Demo mode audits the recorded wallet. Live mode shows the first example wallet: its report when one is already in the
 * cache (a build is 100 or more Coingecko calls, too many for a landing page), else the result the recorder read for it.
 */
async function readAudit(config: AppConfig): Promise<{ audit: Audit | null; wallet: string | null }> {
  if (config.demoMode) {
    const wallet = await readDemoWallet(config);
    if (wallet === null) return { audit: null, wallet };
    const label = config.report.exampleWallets.find((example) => example.address === wallet)?.label ?? null;
    return { audit: auditOf(await cachedWalletReport(wallet, config), label), wallet };
  }
  const example = config.report.exampleWallets[0];
  if (example === undefined) return { audit: null, wallet: null };
  const { address, label } = example;
  if (hasCachedReport(address))
    return { audit: auditOf(await cachedWalletReport(address, config), label), wallet: address };
  const recorded = (await readExampleResults()).find((result) => result.address === address);
  return { audit: recorded === undefined ? null : auditOfExample(recorded), wallet: address };
}

let shared: TtlCache<Landing> | undefined;
/** The last landing that was built: served at once while a newer one is read, so a visit never waits on the providers. */
let lastLanding: Landing | undefined;

/**
 * The three figures of the landing page, read the way their screens read them and kept for `COINGECKO_CACHE_SECONDS`,
 * so a visit makes no new upstream call. Once one landing was built, a visit after it expired gets it at once and the
 * next one is read in the background. Nothing on the page is typed in.
 */
export async function readLanding(config: AppConfig = getConfig()): Promise<Landing> {
  shared ??= new TtlCache<Landing>(config.coingecko.cacheSeconds * MS_PER_SECOND, KEEP_FAILURE_MS, KEPT_LANDINGS);
  const fresh = shared.peek("landing");
  const read = fresh ?? buildLanding(shared, config);
  if (fresh !== undefined || lastLanding === undefined) return read;
  read.catch(() => undefined);
  return lastLanding;
}

function buildLanding(cache: TtlCache<Landing>, config: AppConfig): Promise<Landing> {
  return cache.get("landing", async () => {
    const [feature, swap, auditRead, markets] = await Promise.all([
      orNull(() => readFeature(config), { get: () => lastGood.feature, set: (value) => (lastGood.feature = value) }),
      orNull(() => readSwap(config), { get: () => lastGood.swap, set: (value) => (lastGood.swap = value) }),
      orNull(() => readAudit(config)),
      orNull(() => readMarkets(config)),
    ]);
    lastLanding = {
      feature,
      swap,
      ruleHref: rulePageUrl(feature?.featured.rule ?? defaultRule(config)),
      markets: markets ?? { rows: [], provenance: null },
      audit: auditRead?.audit ?? null,
      auditWallet: auditRead?.wallet ?? null,
    };
    return lastLanding;
  });
}
