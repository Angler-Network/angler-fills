import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { CoingeckoError } from "./errors";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";

export const MANIFEST_FILE = "manifest.json";

const picked = z.object({ pickedBy: z.string() });

/** Where a recorded part came from: the pro API with a key, or the keyless GeckoTerminal API. */
export const RECORDING_SOURCES = ["coingecko-pro", "geckoterminal-public"] as const;
export type RecordingSource = (typeof RECORDING_SOURCES)[number];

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
export async function resolveDemoWallet(config: AppConfig, fixturesDir = FIXTURES_DIR): Promise<string | null> {
  if (config.demoWalletAddress !== undefined) return config.demoWalletAddress;
  return (await readManifest(fixturesDir)).wallet?.address ?? null;
}
