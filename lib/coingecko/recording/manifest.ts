import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { CoingeckoError } from "../errors";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";

export const MANIFEST_FILE = "manifest.json";

const picked = z.object({ pickedBy: z.string() });

/** Where a recorded part came from: the pro API with a key, or the keyless GeckoTerminal API. */
const RECORDING_SOURCES = ["coingecko-pro", "geckoterminal-public"] as const;
export type RecordingSource = (typeof RECORDING_SOURCES)[number];

/** What the report of an example wallet came to when the recorder read it: the card on the report page shows it. */
export const exampleResultSchema = picked.extend({
  label: z.string(),
  address: z.string(),
  recordedAt: z.iso.datetime(),
  window: z.object({ from: z.string(), to: z.string() }),
  /** Swaps in the report, and the part of them that is in the totals. */
  swaps: z.number().int(),
  pricedSwaps: z.number().int(),
  valueIn: z.string(),
  totalCost: z.string(),
  costBps: z.string(),
  /** Priced swaps whose network fee could not be read: their cost has no fee. */
  swapsWithoutNetworkFee: z.number().int(),
  /** Swaps that came within the news window of a headline. Null when the news was not read. */
  swapsWithNews: z.number().int().nullable().default(null),
});

export type ExampleResult = z.infer<typeof exampleResultSchema>;

export const manifestSchema = z.object({
  recordedAt: z.iso.datetime(),
  network: z.string(),
  /** Which API recorded each part. `report` (wallet swaps, candles, transactions) is null when it was not recorded. */
  sources: z.object({ spot: z.enum(RECORDING_SOURCES), report: z.enum(RECORDING_SOURCES).nullable() }),
  wallet: picked
    .extend({
      address: z.string(),
      window: z.object({ from: z.string(), to: z.string() }),
      swaps: z.number().int(),
      tokens: z.number().int(),
      dexes: z.number().int(),
    })
    .nullable(),
  /** The example wallets of the report page, one result each. Empty when the recorder did not read them. */
  examples: z.array(exampleResultSchema).default([]),
  tokens: z.array(picked.extend({ address: z.string(), symbol: z.string() })),
  pools: z.array(picked.extend({ address: z.string(), name: z.string(), dex: z.string().nullable() })),
  swapTxHashes: z.array(z.string()),
  /**
   * The Angler news recorded for the demo tokens, in pages that follow `next_cursor`. `coveredFrom` is the oldest time a
   * coin's pages cover: `window.from` when every page was read, otherwise the oldest item (`truncated`). Null when the
   * run had no ANGLER_API_KEY.
   */
  news: z
    .object({
      window: z.object({ from: z.iso.datetime(), to: z.iso.datetime() }),
      coins: z.array(z.object({ symbol: z.string(), coveredFrom: z.iso.datetime(), truncated: z.boolean() })),
    })
    .nullable()
    .default(null),
  /**
   * What the Headline Orders backtest was recorded for, one entry per token: the time its news and candle windows end (the
   * backtest's "now" in demo mode) and the importance its news was asked for. A rule below it has no recorded news. A
   * token with no entry has no recorded backtest.
   */
  headline: z
    .array(z.object({ recordedAt: z.iso.datetime(), mint: z.string(), minImportance: z.number().int() }))
    .default([]),
  /**
   * What the "Am I late?" gauge was recorded for: the news window (the gauge's "now" in demo mode is its end) and the
   * tokens whose gauge was computed. Null when it was not recorded: the card then says the news is not recorded.
   */
  gauge: z
    .object({
      window: z.object({ from: z.iso.datetime(), to: z.iso.datetime() }),
      /** How the gauge time was picked: from the data, by the recorder. */
      pickedBy: z.string(),
      tokens: z.array(z.object({ address: z.string(), symbol: z.string(), status: z.string() })),
    })
    .nullable()
    .default(null),
});

export type FixtureManifest = z.infer<typeof manifestSchema>;

export async function readManifest(fixturesDir = FIXTURES_DIR): Promise<FixtureManifest> {
  const text = await readFile(path.join(fixturesDir, MANIFEST_FILE), "utf8");
  return manifestSchema.parse(JSON.parse(text));
}

/** The manifest of the recorded fixtures. Demo mode cannot answer without it, so a missing one is a fixture error. */
export async function readRecordedManifest(fixturesDir = FIXTURES_DIR): Promise<FixtureManifest> {
  return readManifest(fixturesDir).catch(() => {
    throw new CoingeckoError("fixture", `fixtures/${MANIFEST_FILE}`, "no recorded manifest. Run pnpm fixtures:record.");
  });
}

export const NO_RECORDED_WALLET =
  "The fixtures hold no demo wallet. Set DEMO_WALLET_ADDRESS or run pnpm fixtures:record with COINGECKO_API_KEY.";

/**
 * DEMO_WALLET_ADDRESS wins; when it is empty the demo opens the wallet the recorder picked.
 * Null when the recording holds no wallet (a keyless recording has the spot data only).
 */
async function resolveDemoWallet(config: AppConfig, fixturesDir = FIXTURES_DIR): Promise<string | null> {
  if (config.demoWalletAddress !== undefined) return config.demoWalletAddress;
  return (await readManifest(fixturesDir)).wallet?.address ?? null;
}

/** A token the recorder picked: the demo has data for these. */
export type RecordedToken = { address: string; symbol: string };

/** The tokens the recorder picked, which are the ones the demo has data for. None when there is no recording. */
export async function readRecordedTokens(fixturesDir = FIXTURES_DIR): Promise<RecordedToken[]> {
  try {
    return (await readManifest(fixturesDir)).tokens.map(({ address, symbol }) => ({ address, symbol }));
  } catch {
    return [];
  }
}

/** The recorded tokens the Headline Orders backtest has data for: a stablecoin or a token not recorded for it is not one. */
export async function readRecordedBacktestTokens(fixturesDir = FIXTURES_DIR): Promise<RecordedToken[]> {
  try {
    const manifest = await readManifest(fixturesDir);
    const recorded = new Set(manifest.headline.map(({ mint }) => mint));
    return manifest.tokens
      .filter(({ address }) => recorded.has(address))
      .map(({ address, symbol }) => ({ address, symbol }));
  } catch {
    return [];
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

/** Null when there is no manifest or it holds no wallet. A manifest that cannot be read or parsed is a real fault and is not hidden. */
export async function readDemoWallet(config: AppConfig, fixturesDir = FIXTURES_DIR): Promise<string | null> {
  try {
    return await resolveDemoWallet(config, fixturesDir);
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw error;
  }
}

/** The recorded results of the example wallets. None when there is no manifest or it holds none. */
export async function readExampleResults(fixturesDir = FIXTURES_DIR): Promise<ExampleResult[]> {
  try {
    return (await readManifest(fixturesDir)).examples;
  } catch {
    return [];
  }
}
