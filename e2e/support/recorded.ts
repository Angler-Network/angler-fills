import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
export const DECIMALS: Record<string, number> = { [SOL_MINT]: 9, [USDC_MINT]: 6, [JUP_MINT]: 6 };

const FIXTURES = path.join(process.cwd(), "fixtures");

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

const pricesEnvelope = z.object({
  body: z.object({ data: z.object({ attributes: z.object({ token_prices: z.record(z.string(), z.string()) }) }) }),
});

/** The USD prices the demo reads for exactly these tokens: the recorded `token_price` response that lists them and no other. */
export function recordedPrices(mints: readonly string[]): Record<string, string> {
  const dir = path.join(FIXTURES, "coingecko");
  for (const name of readdirSync(dir).filter((file) => file.includes("__token_price__"))) {
    const parsed = pricesEnvelope.safeParse(readJson(path.join(dir, name)));
    if (!parsed.success) continue;
    const prices = parsed.data.body.data.attributes.token_prices;
    const keys = Object.keys(prices);
    if (keys.length === mints.length && mints.every((mint) => keys.includes(mint))) return prices;
  }
  throw new Error(`No recorded token price fixture for ${mints.join(", ")}.`);
}

const manifestSchema = z.object({
  recordedAt: z.iso.datetime(),
  wallet: z.object({ address: z.string(), swaps: z.number().int() }),
});

export function recordedWallet(): { address: string; swaps: number } {
  return manifestSchema.parse(readJson(path.join(FIXTURES, "manifest.json"))).wallet;
}

const poolsEnvelope = z.object({
  body: z.object({ data: z.array(z.object({ id: z.string(), attributes: z.object({ reserve_in_usd: z.string() }) })) }),
});

/** The reserve in USD of the first pool the demo lists for a token. */
export function firstPoolReserveUsd(mint: string): string {
  const dir = path.join(FIXTURES, "coingecko");
  const name = readdirSync(dir).find((file) => file.startsWith(`onchain__networks__solana__tokens__${mint}__pools.`));
  if (name === undefined) throw new Error(`No recorded pools fixture for ${mint}.`);
  const [first] = poolsEnvelope.parse(readJson(path.join(dir, name))).body.data;
  if (first === undefined) throw new Error(`The recorded pools of ${mint} are empty.`);
  return first.attributes.reserve_in_usd;
}

const UTC_SECOND_END = "yyyy-mm-dd hh:mm:ss".length;

/** When the fixtures were recorded, as the pages print it in demo mode: `2026-12-08 13:06:35 UTC`. */
export function recordedAtText(): string {
  const { recordedAt } = manifestSchema.parse(readJson(path.join(FIXTURES, "manifest.json")));
  return `${recordedAt.replace("T", " ").slice(0, UTC_SECOND_END)} UTC`;
}
