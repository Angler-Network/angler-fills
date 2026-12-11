import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { poolListSchema } from "@/lib/coingecko/pool";
import { defaultPool, tokenPriceUsd } from "@/lib/spot/pools";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
export const DECIMALS: Record<string, number> = { [SOL_MINT]: 9, [USDC_MINT]: 6, [JUP_MINT]: 6 };

const FIXTURES = path.join(process.cwd(), "fixtures");

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

const poolsEnvelope = z.object({ body: z.unknown() });

/** The USD price of each token in its default pool in the recorded pool lists: the price the pre-trade card values it at. */
export function recordedPrices(mints: readonly string[]): Record<string, string> {
  const dir = path.join(FIXTURES, "coingecko");
  const prices: Record<string, string> = {};
  for (const mint of mints) {
    const name = readdirSync(dir).find((file) => file.startsWith(`onchain__networks__solana__tokens__${mint}__pools.`));
    if (name === undefined) throw new Error(`No recorded pools fixture for ${mint}.`);
    const pools = poolListSchema.parse(poolsEnvelope.parse(readJson(path.join(dir, name))).body);
    const { pool } = defaultPool(pools, mint);
    const price = pool === undefined ? null : tokenPriceUsd(pool, mint);
    if (price === null) throw new Error(`The recorded pools of ${mint} give no price.`);
    prices[mint] = price;
  }
  return prices;
}

const manifestSchema = z.object({
  recordedAt: z.iso.datetime(),
  wallet: z.object({ address: z.string(), swaps: z.number().int() }),
  headline: z.array(z.object({ recordedAt: z.iso.datetime(), mint: z.string() })),
});

export function recordedWallet(): { address: string; swaps: number } {
  return manifestSchema.parse(readJson(path.join(FIXTURES, "manifest.json"))).wallet;
}

const reserveEnvelope = z.object({
  body: z.object({ data: z.array(z.object({ id: z.string(), attributes: z.object({ reserve_in_usd: z.string() }) })) }),
});

/** The reserve in USD of the first pool the demo lists for a token. */
export function firstPoolReserveUsd(mint: string): string {
  const dir = path.join(FIXTURES, "coingecko");
  const name = readdirSync(dir).find((file) => file.startsWith(`onchain__networks__solana__tokens__${mint}__pools.`));
  if (name === undefined) throw new Error(`No recorded pools fixture for ${mint}.`);
  const [first] = reserveEnvelope.parse(readJson(path.join(dir, name))).body.data;
  if (first === undefined) throw new Error(`The recorded pools of ${mint} are empty.`);
  return first.attributes.reserve_in_usd;
}

const UTC_SECOND_END = "yyyy-mm-dd hh:mm:ss".length;

function utcText(iso: string): string {
  return `${iso.replace("T", " ").slice(0, UTC_SECOND_END)} UTC`;
}

/** When the fixtures were recorded, as the pages print it in demo mode: `2026-12-08 13:06:35 UTC`. */
export function recordedAtText(): string {
  return utcText(manifestSchema.parse(readJson(path.join(FIXTURES, "manifest.json"))).recordedAt);
}

/** When the headline backtest was recorded (`--headline-only` records it on its own): the Headline Orders page prints this time. */
export function headlineRecordedAtText(mint = JUP_MINT): string {
  const entry = manifestSchema
    .parse(readJson(path.join(FIXTURES, "manifest.json")))
    .headline.find((recorded) => recorded.mint === mint);
  if (entry === undefined) throw new Error(`The manifest holds no headline recording of ${mint}.`);
  return utcText(entry.recordedAt);
}
