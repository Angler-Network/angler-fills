import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { MANIFEST_FILE, type FixtureManifest } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";
import { pickPools, pickWallet, recordAnomalousVariant } from "./record/pick";
import { poolPickedBy, SPOT_TOKEN_PICKED_BY, walletPickedBy } from "./record/picked-by";
import { createRecorder } from "./record/recorder";
import { pickSpotTokens, recordSpotScreen } from "./record/spot";
import { publishStaged, stagingDir } from "./record/stage";
import { recordSwapData } from "./record/swaps";

// Run with `pnpm fixtures:record`. Needs COINGECKO_API_KEY (Analyst plan) in the environment of that one command.
// `--out <dir>` writes somewhere other than fixtures/. The run records into a staging directory next to the target and
// replaces the recorded files only when everything succeeded.

function outputDir(): string {
  const flag = process.argv.indexOf("--out");
  const value = flag === -1 ? undefined : process.argv[flag + 1];
  return value === undefined ? FIXTURES_DIR : path.resolve(value);
}

async function main(): Promise<void> {
  const config = getConfig();
  if (config.coingecko.apiKey === undefined) {
    throw new Error("COINGECKO_API_KEY is empty. Recording needs a live Coingecko key (Analyst plan or above).");
  }
  const fixturesDir = outputDir();
  const staging = stagingDir(fixturesDir);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  try {
    await record(config, staging);
    await publishStaged(staging, fixturesDir);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function record(config: AppConfig, fixturesDir: string): Promise<void> {
  const recorder = createRecorder(config, fixturesDir);
  const now = new Date();

  console.log(`Picking top ${config.coingecko.network} pools by volume and liquidity`);
  const pools = await pickPools(recorder, config);

  console.log(`Picking a demo wallet from the trades of ${pools.length} pools`);
  const wallet = await pickWallet(recorder, config, pools, now);
  console.log(
    `Wallet ${wallet.address}: ${wallet.summary.swaps} swaps, ${wallet.summary.tokens} tokens, ${wallet.summary.dexes} dexes`,
  );
  await recordAnomalousVariant(recorder, config, wallet);

  console.log("Recording pools, candles and transactions of the wallet's swaps");
  const swapTxHashes = await recordSwapData(recorder, config, wallet.trades, fixturesDir);

  console.log("Recording the spot screen");
  const tokens = pickSpotTokens(pools);
  await recordSpotScreen(recorder, config, tokens);

  const manifest: FixtureManifest = {
    recordedAt: now.toISOString(),
    network: config.coingecko.network,
    wallet: {
      address: wallet.address,
      pickedBy: walletPickedBy(wallet.candidatesChecked),
      window: wallet.window,
      swaps: wallet.summary.swaps,
      tokens: wallet.summary.tokens,
      dexes: wallet.summary.dexes,
    },
    tokens: tokens.map((token) => ({
      address: token.address,
      symbol: token.symbol,
      pickedBy: SPOT_TOKEN_PICKED_BY,
    })),
    pools: pools.map((pool, index) => ({
      address: pool.address,
      name: pool.name,
      dex: pool.dex?.id ?? null,
      pickedBy: poolPickedBy(index + 1),
    })),
    swapTxHashes,
  };
  await writeFile(path.join(fixturesDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Done: ${recorder.requestCount()} Coingecko requests, manifest written.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Recording failed.");
  process.exit(1);
});
