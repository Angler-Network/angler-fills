import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { describe, expect, it } from "vitest";
import { newsPageSchema } from "@/lib/angler/news/news";
import { coinSchema } from "@/lib/coingecko/endpoints/coin";
import { envelopeSchema } from "@/lib/upstream/fixtures";
import { manifestSchema, readManifest } from "@/lib/coingecko/recording/manifest";
import { networkPoolsSchema } from "@/lib/coingecko/endpoints/network-pools";
import { poolSchema } from "@/lib/coingecko/endpoints/pool-details";
import { poolOhlcvSchema } from "@/lib/coingecko/endpoints/pool-ohlcv";
import { poolTradesSchema } from "@/lib/coingecko/endpoints/pool-trades";
import { fixtureName } from "@/lib/coingecko/request";
import { searchPoolsSchema } from "@/lib/coingecko/endpoints/search-pools";
import { tokenPoolsSchema } from "@/lib/coingecko/endpoints/token-pools";
import { tokenPriceSchema } from "@/lib/coingecko/endpoints/token-price";
import { trendingPoolsSchema } from "@/lib/coingecko/endpoints/trending-pools";
import { walletTradesSchema } from "@/lib/coingecko/endpoints/wallet-trades";
import { readNetworkFee } from "@/lib/solana/transaction/transaction-fee";
import { isSolanaSignature } from "@/lib/solana/transaction/signature";
import { parseConfig } from "@/lib/config/config";
import { EXAMPLE } from "./support/env";

const FIXTURES = path.join(process.cwd(), "fixtures");

/** The one place that says which schema reads which endpoint. The first pattern that matches a request path wins. */
const COINGECKO_SCHEMAS: [RegExp, z.ZodType][] = [
  [/^\/onchain\/networks\/[^/]+\/pools$/, networkPoolsSchema],
  [/^\/onchain\/networks\/[^/]+\/trending_pools$/, trendingPoolsSchema],
  [/^\/onchain\/networks\/[^/]+\/pools\/[^/]+$/, poolSchema],
  [/^\/onchain\/networks\/[^/]+\/pools\/[^/]+\/ohlcv\/(minute|hour|day)$/, poolOhlcvSchema],
  [/^\/onchain\/networks\/[^/]+\/pools\/[^/]+\/trades$/, poolTradesSchema],
  [/^\/onchain\/networks\/[^/]+\/tokens\/[^/]+\/pools$/, tokenPoolsSchema],
  [/^\/onchain\/networks\/[^/]+\/wallets\/[^/]+\/trades$/, walletTradesSchema],
  [/^\/onchain\/search\/pools$/, searchPoolsSchema],
  [/^\/onchain\/simple\/networks\/[^/]+\/token_price\/[^/]+$/, tokenPriceSchema],
  [/^\/coins\/[^/]+$/, coinSchema],
];

const ANGLER_SCHEMAS: [RegExp, z.ZodType][] = [[/^\/v1\/news$/, newsPageSchema]];

function schemaFor(table: [RegExp, z.ZodType][], requestPath: string): z.ZodType | undefined {
  return table.find(([pattern]) => pattern.test(requestPath))?.[1];
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

const files = filesUnder(FIXTURES).map((file) => ({ file, relative: path.relative(FIXTURES, file) }));
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

function inDir(dir: string) {
  return files.filter(({ relative }) => relative.startsWith(`${dir}${path.sep}`));
}

describe("the committed fixtures", () => {
  it("hold only files this test knows how to read", () => {
    const known = files.filter(
      ({ relative }) => relative === "manifest.json" || /^(coingecko|angler|solana)[\\/][^\\/]+\.json$/.test(relative),
    );
    expect(files.map(({ relative }) => relative).filter((r) => !known.some((k) => k.relative === r))).toEqual([]);
  });

  it("have a manifest the demo can read", async () => {
    expect(manifestSchema.safeParse(readJson(path.join(FIXTURES, "manifest.json"))).success).toBe(true);
    await expect(readManifest()).resolves.toBeDefined();
  });

  /** One line per file that fails: a missing schema, a body the schema rejects, or a name demo mode would not look up. */
  function envelopeProblems(dir: string, table: [RegExp, z.ZodType][]): string[] {
    return inDir(dir).flatMap(({ relative }) => {
      const envelope = envelopeSchema.safeParse(readJson(path.join(FIXTURES, relative)));
      if (!envelope.success) return [`${relative}: not a { request, body } envelope`];
      const { request, body } = envelope.data;
      const schema = schemaFor(table, request.path);
      if (schema === undefined) return [`${relative}: no schema is mapped to ${request.path}`];
      const parsed = schema.safeParse(body);
      if (!parsed.success) return [`${relative}: ${parsed.error.message}`];
      return path.basename(relative) === fixtureName(request)
        ? []
        : [`${relative}: demo mode looks this request up as ${fixtureName(request)}`];
    });
  }

  it("under fixtures/coingecko parse with the schema of their endpoint, under the name demo mode looks up", () => {
    expect(inDir("coingecko").length).toBeGreaterThan(0);
    expect(envelopeProblems("coingecko", COINGECKO_SCHEMAS)).toEqual([]);
  });

  it("under fixtures/angler parse with the schema of their endpoint, under the name demo mode looks up", () => {
    expect(envelopeProblems("angler", ANGLER_SCHEMAS)).toEqual([]);
  });

  it("under fixtures/solana hold a fee the report can read, under their signature", async () => {
    const config = parseConfig({ ...EXAMPLE, DEMO_MODE: "true" });
    const problems: string[] = [];
    for (const { relative } of inDir("solana")) {
      const signature = path.basename(relative, ".json");
      const fee = isSolanaSignature(signature) ? await readNetworkFee(signature, config) : null;
      if (fee?.status !== "read") problems.push(`${relative}: no fee can be read`);
    }
    expect(problems).toEqual([]);
  });

  it("hold a transaction for every swap the manifest names", async () => {
    const { swapTxHashes } = await readManifest();
    const recorded = new Set(inDir("solana").map(({ relative }) => path.basename(relative, ".json")));
    expect(swapTxHashes.filter((hash) => !recorded.has(hash))).toEqual([]);
  });
});
