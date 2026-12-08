import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { AppConfig } from "@/lib/config";
import { FIXTURES_DIR } from "@/lib/fixtures-dir";

export const MANIFEST_FILE = "manifest.json";

const picked = z.object({ pickedBy: z.string() });

export const manifestSchema = z.object({
  recordedAt: z.iso.datetime(),
  network: z.string(),
  wallet: picked.extend({
    address: z.string(),
    window: z.object({ from: z.string(), to: z.string() }),
    swaps: z.number().int(),
    tokens: z.number().int(),
    dexes: z.number().int(),
  }),
  tokens: z.array(picked.extend({ address: z.string(), symbol: z.string() })),
  pools: z.array(picked.extend({ address: z.string(), name: z.string(), dex: z.string().nullable() })),
  swapTxHashes: z.array(z.string()),
});

export type FixtureManifest = z.infer<typeof manifestSchema>;

export async function readManifest(fixturesDir = FIXTURES_DIR): Promise<FixtureManifest> {
  const text = await readFile(path.join(fixturesDir, MANIFEST_FILE), "utf8");
  return manifestSchema.parse(JSON.parse(text));
}

/** DEMO_WALLET_ADDRESS wins; when it is empty the demo opens the wallet the recorder picked. */
export async function resolveDemoWallet(config: AppConfig, fixturesDir = FIXTURES_DIR): Promise<string> {
  return config.demoWalletAddress ?? (await readManifest(fixturesDir)).wallet.address;
}
