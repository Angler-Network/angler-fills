import "server-only";
import { readDemoWallet, readExampleResults } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import { cachedBacktest } from "@/lib/headline/ingest/backtest-cache";
import type { Rule } from "@/lib/headline/types";
import { rulePageUrl } from "@/lib/headline/view/rule-link";
import { readMainPool, readTradePrices } from "@/lib/pretrade/market";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/report-cache";
import { MS_PER_SECOND } from "@/lib/time";
import { TtlCache } from "@/lib/ttl-cache";
import { type Audit, auditOf, auditOfExample, type Finding, findingOf, type PoolShare, poolShareOf } from "./figures";

export type Landing = {
  finding: Finding | null;
  swap: PoolShare | null;
  audit: Audit | null;
  /** The page's link to the rule of the finding: it opens the same rule and runs it. */
  ruleHref: string;
  /** The wallet the audit card opens, when there is one: the recorded demo wallet, or the first example wallet. */
  auditWallet: string | null;
};

/** The size the swap card is shown for on the landing page: one SOL. */
const SWAP_SIZE_SOL = "1";
const KEEP_FAILURE_MS = 0;
const KEPT_LANDINGS = 1;

/** The last figure of each card that was read well: a read that fails shows it again, with its own read time, not a card with no number. */
const lastGood: { finding?: Finding; swap?: PoolShare } = {};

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

/** The rule of the finding: the page's default rule on the default token. */
export function defaultRule(config: AppConfig): Rule {
  const { defaults } = config.headline;
  return {
    token: config.defaultTokenMint,
    side: "buy" as const,
    minImportance: defaults.minImportance,
    keyword: "",
    sizeUsd: defaults.sizeUsd,
    holdingMinutes: defaults.holdingMinutes,
    maxCostBps: defaults.maxCostBps,
  };
}

async function readFinding(config: AppConfig): Promise<Finding | null> {
  // The same cache as the Headline Orders page and the warm-up: the finding and the page's first run are one read.
  return findingOf(await cachedBacktest(defaultRule(config), config), config.headline.defaults);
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
    const [finding, swap, auditRead] = await Promise.all([
      orNull(() => readFinding(config), { get: () => lastGood.finding, set: (value) => (lastGood.finding = value) }),
      orNull(() => readSwap(config), { get: () => lastGood.swap, set: (value) => (lastGood.swap = value) }),
      orNull(() => readAudit(config)),
    ]);
    lastLanding = {
      finding,
      swap,
      ruleHref: rulePageUrl(defaultRule(config)),
      audit: auditRead?.audit ?? null,
      auditWallet: auditRead?.wallet ?? null,
    };
    return lastLanding;
  });
}
