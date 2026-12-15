import "server-only";
import { readDemoWallet, readExampleResults } from "@/lib/coingecko/recording/manifest";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { cachedBacktest } from "@/lib/headline/ingest/backtest/backtest-cache";
import type { Study } from "@/lib/headline/study/schema";
import { lateEntryPageUrl, replayPageUrl, rulePageUrl } from "@/lib/headline/view/rule/rule-link";
import type { Rule } from "@/lib/headline/types";
import { readMainPool, readTradePrices } from "@/lib/pretrade/market";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/cache/report-cache";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { inBackground } from "@/lib/shared/async/warm-queue";
import { defaultRule } from "./default-rule";
import { featuredRule } from "./featured";
import { type Featured, featureOf } from "./featured-rule";
import { type Audit, auditOf, auditOfExample, type Finding, findingOf, type PoolShare, poolShareOf } from "./figures";
import { type Markets, readMarkets } from "./markets";

/** The featured rule's card: its medians, what it did and its median path, all from the one backtest the rule's link opens. */
export type Feature = { finding: Finding; featured: Featured; study: Study };

export type LateEntryLink = { href: string; minutes: number };

export type Landing = {
  feature: Feature | null;
  swap: PoolShare | null;
  audit: Audit | null;
  /** The page's link to the featured rule: it opens the same rule and runs it, and answers from the same kept backtest. */
  ruleHref: string;
  /** The same rule's link that also replays its newest priced headline step by step, once its backtest is read. */
  replayHref: string;
  /** The same rule's link that opens on its "entry later" card, and the minutes that card moves the entry by. */
  lateEntry: LateEntryLink;
  /** The tokens the app offers, with their pool figures and their latest headline. */
  markets: Markets;
  /** The wallet the audit card opens, when there is one: the recorded demo wallet, or the first example wallet. */
  auditWallet: string | null;
  /** True until the server's first build after a start: the cards are still being read, not empty. */
  reading: boolean;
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
async function readFeature(config: AppConfig): Promise<Feature | null> {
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

function lateEntryLink(rule: Rule, config: AppConfig): LateEntryLink {
  return { href: lateEntryPageUrl(rule), minutes: config.headline.lateEntryMinutes };
}

let shared: TtlCache<Landing> | undefined;
/** The last landing that was built: what every visit gets, while a newer one is read in the background. */
let lastLanding: Landing | undefined;

/** The page before the first build: every card without its figure, and the links still work. */
function emptyLanding(config: AppConfig): Landing {
  return {
    feature: null,
    swap: null,
    audit: null,
    ruleHref: rulePageUrl(defaultRule(config)),
    replayHref: replayPageUrl(defaultRule(config)),
    lateEntry: lateEntryLink(defaultRule(config), config),
    markets: { rows: [], provenance: null },
    auditWallet: null,
    reading: true,
  };
}

/**
 * The figures of the landing page, read the way their screens read them and kept for `COINGECKO_CACHE_SECONDS`. A visit
 * never waits on the providers: it gets the last landing that was built (the page without figures until the first build)
 * and, when that one expired, starts the next build in the background queue. Nothing on the page is typed in.
 */
export function readLanding(config: AppConfig = getConfig()): Promise<Landing> {
  shared ??= new TtlCache<Landing>(config.coingecko.cacheSeconds * MS_PER_SECOND, KEEP_FAILURE_MS, KEPT_LANDINGS);
  // Demo mode reads recorded files: its first build is quick, so the first visit gets the figures.
  if (config.demoMode && lastLanding === undefined) return buildLanding(config);
  if (shared.peek("landing") === undefined) {
    inBackground(config.headline.warmConcurrency, () => buildLanding(config)).catch(() => undefined);
  }
  return Promise.resolve(lastLanding ?? emptyLanding(config));
}

/** Builds the landing now, or joins the build already running: the warm-up's step. */
export function buildLanding(config: AppConfig = getConfig()): Promise<Landing> {
  shared ??= new TtlCache<Landing>(config.coingecko.cacheSeconds * MS_PER_SECOND, KEEP_FAILURE_MS, KEPT_LANDINGS);
  return shared.get("landing", async () => {
    const [feature, swap, auditRead, markets] = await Promise.all([
      orNull(() => readFeature(config), { get: () => lastGood.feature, set: (value) => (lastGood.feature = value) }),
      orNull(() => readSwap(config), { get: () => lastGood.swap, set: (value) => (lastGood.swap = value) }),
      orNull(() => readAudit(config)),
      orNull(() => readMarkets(config)),
    ]);
    const rule = feature?.featured.rule ?? defaultRule(config);
    lastLanding = {
      feature,
      swap,
      ruleHref: rulePageUrl(rule),
      replayHref: replayPageUrl(rule),
      lateEntry: lateEntryLink(rule, config),
      markets: markets ?? { rows: [], provenance: null },
      audit: auditRead?.audit ?? null,
      auditWallet: auditRead?.wallet ?? null,
      reading: false,
    };
    return lastLanding;
  });
}
