import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ANGLER_SUBDIR } from "@/lib/angler/fixtures";
import { MANIFEST_FILE, type FixtureManifest, readManifest } from "@/lib/coingecko/recording/manifest";
import type { Pool } from "@/lib/coingecko/endpoints/pool";
import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";
import { recordHeadlineBacktests } from "./record/stages/headline";
import { readRecorderEnv, type RecorderEnv } from "./record/env";
import { recordExamples } from "./record/examples";
import { recordGauge } from "./record/stages/gauge";
import { latencySymbols, recordPublicationCandles } from "./record/stages/latency";
import { recordNews } from "./record/stages/news";
import { type PickedWallet, pickPools, pickTrendingPools, pickWallet, recordAnomalousVariant } from "./record/pick";
import { poolPickedBy, walletPickedBy } from "./record/picked-by";
import { createRecorder, type Recorder } from "./record/recorder";
import { pickScreenTokens, recordSpotScreen } from "./record/stages/spot";
import { publishStaged, stagingDir } from "./record/stage";
import { recordSwapData } from "./record/stages/swaps";

// Run with `pnpm fixtures:record`. With COINGECKO_API_KEY (Analyst plan) in the environment of that one command it records
// everything. Without a key it records the spot screen only, from the keyless GeckoTerminal API (Coingecko's own).
// `--out <dir>` writes somewhere other than fixtures/. `--pick-only` (needs a key) picks the pools and the wallet,
// prints the choice and writes nothing. `--gauge-only` (needs ANGLER_API_KEY) adds the "Am I late?" gauge to the
// recording already in the target directory: it writes the gauge's files next to the others and then the manifest.
// `--headline-only` (needs COINGECKO_API_KEY and ANGLER_API_KEY) adds the Headline Orders backtest of each demo token that has
// none (not a stablecoin) to the recording already in the target directory: its news, one candle window around each
// headline, the SOL price. It sets the manifest's `headline`; at most `HEADLINE_RECORD_MAX_WINDOWS` windows a token.
// `--news-only` (needs ANGLER_API_KEY and a recording with no report) records the Angler news of the manifest's tokens
// for the window of the manifest and changes nothing else. The run records into a staging directory next to the target and
// replaces the recorded files only when everything succeeded.

function outputDir(): string {
  const flag = process.argv.indexOf("--out");
  const value = flag === -1 ? undefined : process.argv[flag + 1];
  return value === undefined ? FIXTURES_DIR : path.resolve(value);
}

const PICK_ONLY = process.argv.includes("--pick-only");
const GAUGE_ONLY = process.argv.includes("--gauge-only");
const NEWS_ONLY = process.argv.includes("--news-only");
const HEADLINE_ONLY = process.argv.includes("--headline-only");
const EXAMPLES_ONLY = process.argv.includes("--examples-only");

async function main(): Promise<void> {
  const config = getConfig();
  const env = readRecorderEnv();
  const fixturesDir = outputDir();
  if (GAUGE_ONLY) return addGauge(config, env, fixturesDir);
  if (HEADLINE_ONLY) return addHeadline(config, env, fixturesDir);
  if (EXAMPLES_ONLY) return addExamples(config, env, fixturesDir);
  const staging = stagingDir(fixturesDir);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  try {
    if (NEWS_ONLY) {
      await recordNewsOnly(config, fixturesDir, staging);
    } else {
      await record(config, env, staging);
      if (!PICK_ONLY) await publishStaged(staging, fixturesDir);
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Sets one field of the manifest on the file's own JSON, so the other fields keep their order and the diff is that field. */
async function writeManifestField(fixturesDir: string, field: Record<string, unknown>): Promise<void> {
  const file = path.join(fixturesDir, MANIFEST_FILE);
  const recorded: Record<string, unknown> = JSON.parse(await readFile(file, "utf8"));
  await writeFile(file, `${JSON.stringify({ ...recorded, ...field }, null, 2)}\n`);
}

/** Hash-named files never collide, and the manifest is written last, so a failed run leaves the recording as it was. */
async function addGauge(config: AppConfig, env: RecorderEnv, fixturesDir: string): Promise<void> {
  const recorder = createRecorder(config, env, fixturesDir);
  const manifest = await readManifest(fixturesDir);
  const gauge = await recordGauge(recorder, config, fixturesDir, manifest.tokens, new Date());
  if (gauge === null) throw new Error("--gauge-only needs ANGLER_API_KEY.");
  await writeManifestField(fixturesDir, { gauge });
  console.log(`Done: ${recorder.requestCount()} requests, gauge added to the manifest.`);
}

/**
 * Reads the report of each example wallet of the report page and sets the manifest's `examples`: the memecoin seller is
 * the demo wallet, the other two are picked from pool trades. It records no fixture: the reports are read live and only
 * their totals are kept. It needs COINGECKO_API_KEY; with ANGLER_API_KEY the news section of each is read too.
 */
async function addExamples(config: AppConfig, env: RecorderEnv, fixturesDir: string): Promise<void> {
  const staging = stagingDir(fixturesDir);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  try {
    const recorder = createRecorder(config, env, staging);
    if (recorder.source !== "coingecko-pro") throw new Error("--examples-only needs COINGECKO_API_KEY.");
    const manifest = await readManifest(fixturesDir);
    const pools = [...(await pickTrendingPools(recorder, config)), ...(await pickPools(recorder, config))];
    const examples = await recordExamples(recorder, config, pools, manifest.wallet, new Date());
    await writeManifestField(fixturesDir, { examples });
    console.log(
      `Done: ${recorder.requestCount()} Coingecko requests to pick, ${examples.length} examples in the manifest.`,
    );
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Records the headline backtest of each demo token that has none in the recording already in the target directory, then sets the manifest field. */
async function addHeadline(config: AppConfig, env: RecorderEnv, fixturesDir: string): Promise<void> {
  const recorder = createRecorder(config, env, fixturesDir);
  const manifest = await readManifest(fixturesDir);
  const headline = await recordHeadlineBacktests(
    recorder,
    config,
    env.headlineMaxWindows,
    fixturesDir,
    manifest.tokens,
    manifest.headline,
    new Date(),
  );
  if (headline.length === manifest.headline.length)
    throw new Error(
      "--headline-only found nothing to record. It needs COINGECKO_API_KEY and ANGLER_API_KEY, and a token with no recorded backtest.",
    );
  await writeManifestField(fixturesDir, { headline });
  console.log(`Done: ${recorder.requestCount()} Coingecko requests, headline backtest added to the manifest.`);
}

/**
 * Adds the news to a recording that has none: the symbols of the manifest's tokens, for the window of its `recordedAt`, so
 * a demo-mode read builds the requests that name these fixtures. A recording with a report also holds the news of the
 * tokens the wallet traded, which this run does not know, so it is refused.
 */
async function recordNewsOnly(config: AppConfig, fixturesDir: string, staging: string): Promise<void> {
  const manifest = await readManifest(fixturesDir);
  if (manifest.sources.report !== null)
    throw new Error("--news-only needs a recording with no report. Run the full recorder.");
  const news = await recordNews(
    config,
    staging,
    manifest.tokens.map((token) => token.symbol),
    new Date(manifest.recordedAt),
  );
  if (news === null) throw new Error("--news-only needs ANGLER_API_KEY.");
  await publishStaged(staging, fixturesDir, [ANGLER_SUBDIR]);
  await writeManifestField(fixturesDir, { news: news.manifest });
  console.log("Done: the news is recorded, nothing else changed.");
}

type RecordedReport = Pick<FixtureManifest, "wallet" | "swapTxHashes"> & { trades: WalletTrade[] };

async function pickDemoWallet(recorder: Recorder, config: AppConfig, pools: Pool[], now: Date): Promise<PickedWallet> {
  const trending = await pickTrendingPools(recorder, config);
  console.log(`Picking a demo wallet from the trades of ${pools.length} top and ${trending.length} trending pools`);
  const wallet = await pickWallet(recorder, config, [...trending, ...pools], now);
  const { address, summary, longTailSwaps, candidatesChecked } = wallet;
  console.log(
    `Wallet ${address}: ${summary.swaps} swaps, ${summary.tokens} tokens, ${summary.dexes} dexes, ` +
      `${longTailSwaps} long-tail swaps, ${candidatesChecked} candidates checked`,
  );
  return wallet;
}

async function recordReport(
  recorder: Recorder,
  config: AppConfig,
  pools: Pool[],
  now: Date,
  fixturesDir: string,
): Promise<RecordedReport> {
  const wallet = await pickDemoWallet(recorder, config, pools, now);
  await recordAnomalousVariant(recorder, config, wallet);

  console.log("Recording pools, candles and transactions of the wallet's swaps");
  const swapTxHashes = await recordSwapData(recorder, config, wallet.trades, fixturesDir);
  const { address, window, summary, candidatesChecked, longTailSwaps } = wallet;
  const picked = {
    address,
    pickedBy: walletPickedBy(candidatesChecked, longTailSwaps),
    window,
    swaps: summary.swaps,
    tokens: summary.tokens,
    dexes: summary.dexes,
  };
  return { wallet: picked, swapTxHashes, trades: wallet.trades };
}

async function record(config: AppConfig, env: RecorderEnv, fixturesDir: string): Promise<void> {
  const recorder = createRecorder(config, env, fixturesDir);
  const now = new Date();
  const withReport = recorder.source === "coingecko-pro";
  if (PICK_ONLY && !withReport) throw new Error("--pick-only needs COINGECKO_API_KEY.");
  if (!withReport) {
    console.log("COINGECKO_API_KEY is empty: recording the spot screen only, from the keyless GeckoTerminal API.");
  }

  console.log(`Picking top ${config.coingecko.network} pools by volume and liquidity`);
  const pools = await pickPools(recorder, config);
  if (PICK_ONLY) {
    await pickDemoWallet(recorder, config, pools, now);
    console.log(`Dry run: ${recorder.requestCount()} requests, nothing written.`);
    return;
  }
  const report = withReport ? await recordReport(recorder, config, pools, now, fixturesDir) : undefined;

  console.log("Recording the spot screen");
  const screenTokens = await pickScreenTokens(recorder, config, pools);
  await recordSpotScreen(
    recorder,
    config,
    screenTokens.map((entry) => entry.token),
  );

  console.log("Recording the headline backtest data of the demo tokens");
  const headline = await recordHeadlineBacktests(
    recorder,
    config,
    env.headlineMaxWindows,
    fixturesDir,
    screenTokens.map((entry) => entry.token),
    [],
    now,
  );

  console.log("Recording the news of the demo tokens and of the tokens the wallet traded");
  const tradedSymbols = report === undefined ? [] : await latencySymbols(recorder, config, report.trades);
  const news = await recordNews(
    config,
    fixturesDir,
    [...screenTokens.map((entry) => entry.token.symbol), ...tradedSymbols],
    now,
  );
  if (news !== null && report !== undefined) {
    const candles = await recordPublicationCandles(recorder, config, report.trades, news.items);
    console.log(`Recorded the candles at publication for ${candles} swaps with news before them`);
  }

  console.log("Recording the gauge of the demo tokens");
  const gauge = await recordGauge(
    recorder,
    config,
    fixturesDir,
    screenTokens.map((entry) => entry.token),
    now,
  );

  const manifest: FixtureManifest = {
    recordedAt: now.toISOString(),
    network: config.coingecko.network,
    sources: { spot: recorder.source, report: withReport ? recorder.source : null },
    wallet: report?.wallet ?? null,
    tokens: screenTokens.map(({ token, pickedBy }) => ({ address: token.address, symbol: token.symbol, pickedBy })),
    pools: pools.map((pool, index) => ({
      address: pool.address,
      name: pool.name,
      dex: pool.dex?.id ?? null,
      pickedBy: poolPickedBy(index + 1),
    })),
    swapTxHashes: report?.swapTxHashes ?? [],
    news: news?.manifest ?? null,
    examples: [],
    headline,
    gauge,
  };
  await writeFile(path.join(fixturesDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Done: ${recorder.requestCount()} requests, manifest written.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Recording failed.");
  process.exit(1);
});
