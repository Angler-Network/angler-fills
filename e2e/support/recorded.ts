import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { type Pool, poolListSchema } from "@/lib/coingecko/endpoints/pool";
import { mainPool } from "@/lib/spot/pools/main-pool";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { tokenPriceUsd } from "@/lib/spot/pools/pools";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
export const DECIMALS: Record<string, number> = { [SOL_MINT]: 9, [USDC_MINT]: 6, [JUP_MINT]: 6 };

const FIXTURES = path.join(process.cwd(), "fixtures");

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

const poolsEnvelope = z.object({ body: z.unknown() });

const ENV_EXAMPLE = readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
/** The pool rule of `.env.example`, which the demo server runs with. */
const MAX_LIQUIDITY_TO_VOLUME = /^POOL_MAX_LIQUIDITY_TO_VOLUME=(.+)$/m.exec(ENV_EXAMPLE)?.[1] ?? "";
const ACTIVE_TRADE_SHARE = /^POOL_ACTIVE_TRADE_SHARE=(.+)$/m.exec(ENV_EXAMPLE)?.[1] ?? "";
/** The size of the reference quote the swap card measures its cost against, in USD. */
export const QUOTE_REFERENCE_USD = /^QUOTE_REFERENCE_USD=(.+)$/m.exec(ENV_EXAMPLE)?.[1] ?? "";

function recordedPools(mint: string): Pool[] {
  const dir = path.join(FIXTURES, "coingecko");
  const name = readdirSync(dir).find((file) => file.startsWith(`onchain__networks__solana__tokens__${mint}__pools.`));
  if (name === undefined) throw new Error(`No recorded pools fixture for ${mint}.`);
  return poolListSchema.parse(poolsEnvelope.parse(readJson(path.join(dir, name))).body);
}

/** The main pool of a token in the recorded pool lists: the pool the page, the swap card and the backtest use for it. */
function recordedMainPool(mint: string): Pool {
  const { pool } = mainPool(recordedPools(mint), mint, {
    maxLiquidityToVolume: MAX_LIQUIDITY_TO_VOLUME,
    activeTradeShare: ACTIVE_TRADE_SHARE,
  });
  if (pool === undefined) throw new Error(`The recorded pools of ${mint} are empty.`);
  return pool;
}

/** The USD price of each token in its main pool in the recorded pool lists: the price the pre-trade card values it at. */
export function recordedPrices(mints: readonly string[]): Record<string, string> {
  const prices: Record<string, string> = {};
  for (const mint of mints) {
    const price = tokenPriceUsd(recordedMainPool(mint), mint);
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

/** The reserve in USD of the main pool of a token in the recorded pool lists. */
export function mainPoolReserveUsd(mint: string): string {
  const { reserveInUsd } = recordedMainPool(mint);
  if (reserveInUsd === null) throw new Error(`The main pool of ${mint} has no recorded liquidity.`);
  return reserveInUsd;
}

function utcText(iso: string): string {
  return formatUtcSecond(Math.floor(Date.parse(iso) / MS_PER_SECOND));
}

/** When the fixtures were recorded, as the pages print it in demo mode: `8 Dec 2026, 13:06:35 UTC`. */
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
