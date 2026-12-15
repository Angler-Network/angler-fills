import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { FIXTURES_DIR } from "@/lib/config/fixtures-dir";
import { isSolanaSignature } from "./signature";

export const SOLANA_SUBDIR = "solana";

/** The signature becomes a file name, so anything but a base58 signature is refused. */
export function transactionFixturePath(signature: string, fixturesDir = FIXTURES_DIR): string {
  if (!isSolanaSignature(signature)) throw new Error("Not a base58 Solana transaction signature.");
  return path.join(fixturesDir, SOLANA_SUBDIR, `${signature}.json`);
}

/** Saves the full JSON-RPC answer of getTransaction, so demo mode parses the same shape as the network. */
export async function writeTransactionFixture(
  signature: string,
  body: unknown,
  fixturesDir = FIXTURES_DIR,
): Promise<void> {
  const file = transactionFixturePath(signature, fixturesDir);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(body, null, 2)}\n`);
}

/** The recorded JSON-RPC answer of getTransaction, or undefined when the file is missing or is not JSON. */
export async function readTransactionFixture(
  signature: string,
  fixturesDir = FIXTURES_DIR,
): Promise<unknown | undefined> {
  try {
    return JSON.parse(await readFile(transactionFixturePath(signature, fixturesDir), "utf8"));
  } catch {
    return undefined;
  }
}
