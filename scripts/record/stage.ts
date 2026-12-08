import { mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { COINGECKO_SUBDIR } from "@/lib/coingecko/fixtures";
import { MANIFEST_FILE } from "@/lib/coingecko/manifest";
import { SOLANA_SUBDIR } from "@/lib/solana/transaction-fixtures";

const STAGING_SUFFIX = ".recording";
const RECORDED_ENTRIES = [COINGECKO_SUBDIR, SOLANA_SUBDIR, MANIFEST_FILE];

/** A recording run writes here, so a failed run never leaves new files next to an old manifest. */
export function stagingDir(fixturesDir: string): string {
  return `${fixturesDir}${STAGING_SUFFIX}`;
}

/** Replaces the recorded entries of `fixturesDir` with the ones in `staging`, then removes `staging`. */
export async function publishStaged(staging: string, fixturesDir: string): Promise<void> {
  await mkdir(fixturesDir, { recursive: true });
  for (const entry of RECORDED_ENTRIES) {
    await rm(path.join(fixturesDir, entry), { recursive: true, force: true });
    await rename(path.join(staging, entry), path.join(fixturesDir, entry));
  }
  await rm(staging, { recursive: true, force: true });
}
