import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { MANIFEST_FILE, type FixtureManifest, readManifest } from "@/lib/coingecko/manifest";
import type { Pool } from "@/lib/coingecko/pool";
import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import { type AppConfig, getConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { recordHeadlineMarket } from "./record/headline";
import { recordGauge } from "./record/gauge";
import { latencySymbols, recordPublicationCandles } from "./record/latency";
import { recordNews } from "./record/news";
import { type PickedWallet, pickPools, pickTrendingPools, pickWallet, recordAnomalousVariant } from "./record/pick";
import { poolPickedBy, walletPickedBy } from "./record/picked-by";
import { createRecorder, type Recorder } from "./record/recorder";
import { pickScreenTokens, recordSpotScreen } from "./record/spot";
import { publishStaged, stagingDir } from "./record/stage";
import { recordSwapData } from "./record/swaps";

// Run with `pnpm fixtures:record`. With COINGECKO_API_KEY (Analyst plan) in the environment of that one command it records
// everything. Without a key it records the spot screen only, from the keyless GeckoTerminal API (Coingecko's own).
// `--out <dir>` writes somewhere other than fixtures/. `--pick-only` (needs a key) picks the pools and the wallet,
// prints the choice and writes nothing. `--gauge-at <ISO time>` computes the gauge as of that time in the past (the news of the
// 29 days before it and the age counted to it) instead of now, to record a moment when a demo token had fresh news. `--gauge-only` (needs ANGLER_API_KEY) adds the "Am I late?" gauge to the
// recording already in the target directory: it writes the gauge's files next to the others and then the manifest. The run records into a staging directory next to the target and
// replaces the recorded files only when everything succeeded.

function outputDir(): string {
  const flag = process.argv.indexOf("--out");
  const value = flag === -1 ? undefined : process.argv[flag + 1];
  return value === undefined ? FIXTURES_DIR : path.resolve(value);
}

const PICK_ONLY = process.argv.includes("--pick-only");
const GAUGE_ONLY = process.argv.includes("--gauge-only");

function gaugeTime(now: Date): Date {
  const flag = process.argv.indexOf("--gauge-at");
  if (flag === -1) return now;
  const at = new Date(process.argv[flag + 1] ?? "");
  if (Number.isNaN(at.getTime()) || at.getTime() > now.getTime())
    throw new Error("--gauge-at needs an ISO time in the past.");
  return at;
}

async function main(): Promise<void> {
  const config = getConfig();
  const fixturesDir = outputDir();
  if (GAUGE_ONLY) return addGauge(config, fixturesDir);
  const staging = stagingDir(fixturesDir);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  try {
    await record(config, staging);
    if (!PICK_ONLY) await publishStaged(staging, fixturesDir);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Hash-named files never collide, and the manifest is written last, so a failed run leaves the recording as it was. */
async function addGauge(config: AppConfig, fixturesDir: string): Promise<void> {
  const recorder = createRecorder(config, fixturesDir);
  const manifest = await readManifest(fixturesDir);
  const gauge = await recordGauge(recorder, config, fixturesDir, manifest.tokens, gaugeTime(new Date()));
  if (gauge === null) throw new Error("--gauge-only needs ANGLER_API_KEY.");
  await writeFile(path.join(fixturesDir, MANIFEST_FILE), `${JSON.stringify({ ...manifest, gauge }, null, 2)}\n`);
  console.log(`Done: ${recorder.requestCount()} requests, gauge added to the manifest.`);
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

async function record(config: AppConfig, fixturesDir: string): Promise<void> {
  const recorder = createRecorder(config, fixturesDir);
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
  await recordHeadlineMarket(
    recorder,
    config,
    screenTokens.map((entry) => entry.token),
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
    gaugeTime(now),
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
    gauge,
  };
  await writeFile(path.join(fixturesDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Done: ${recorder.requestCount()} requests, manifest written.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Recording failed.");
  process.exit(1);
});
