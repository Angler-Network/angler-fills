import { access, mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { ANGLER_SUBDIR } from "@/lib/angler/fixtures";
import { COINGECKO_SUBDIR } from "@/lib/coingecko/recording/fixtures";
import { MANIFEST_FILE } from "@/lib/coingecko/recording/manifest";
import { SOLANA_SUBDIR } from "@/lib/solana/transaction/transaction-fixtures";

const STAGING_SUFFIX = ".recording";
const RECORDED_ENTRIES = [COINGECKO_SUBDIR, SOLANA_SUBDIR, ANGLER_SUBDIR, MANIFEST_FILE];

/** A recording run writes here, so a failed run never leaves new files next to an old manifest. */
export function stagingDir(fixturesDir: string): string {
  return `${fixturesDir}${STAGING_SUFFIX}`;
}

async function exists(target: string): Promise<boolean> {
  return access(target).then(
    () => true,
    () => false,
  );
}

/**
 * Replaces the recorded entries of `fixturesDir` (or only `entries`) with the ones in `staging`, then removes `staging`. An entry the run
 * did not record (the Solana transactions of a keyless run, the news of a run without ANGLER_API_KEY) is removed too, so old files never sit next to a new manifest.
 */
export async function publishStaged(
  staging: string,
  fixturesDir: string,
  entries: readonly string[] = RECORDED_ENTRIES,
): Promise<void> {
  await mkdir(fixturesDir, { recursive: true });
  for (const entry of entries) {
    await rm(path.join(fixturesDir, entry), { recursive: true, force: true });
    if (await exists(path.join(staging, entry))) await rename(path.join(staging, entry), path.join(fixturesDir, entry));
  }
  await rm(staging, { recursive: true, force: true });
}
