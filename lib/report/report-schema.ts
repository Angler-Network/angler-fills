import { z } from "zod";
import { provenanceSchema } from "@/lib/shared/provenance";
import { latencySchema } from "./latency-schema";

// The JSON of GET /api/report/[wallet]. The page parses it with this schema and takes its types from here.
// Every amount, price and sum is a decimal string, never a JSON number.

const decimal = z.string();

const tokenAmount = z.object({ address: z.string(), amount: decimal });

const swap = z.object({
  txSignature: z.string(),
  poolAddress: z.string(),
  dex: z.string(),
  timestamp: z.number().int(),
  sold: tokenAmount,
  bought: tokenAmount,
  executedSoldPriceUsd: decimal.nullable(),
  executedBoughtPriceUsd: decimal.nullable(),
  networkFeeLamports: z.string().nullable(),
  /** The fee as its base (5000 lamports per signature) and priority parts. Absent in answers made before the split. */
  networkFeeParts: z.object({ baseLamports: z.string(), priorityLamports: z.string() }).nullish(),
  /** Set for a swap of a scaled token (Token-2022 scaled UI amount): the multiplier, its source, and what was done with the amounts. */
  scaledUi: z
    .array(
      z.union([
        z.object({
          mint: z.string(),
          unit: z.enum(["converted", "converted_assumed", "already_ui"]),
          multiplier: decimal,
          readAt: z.string(),
          basis: z.enum(["in_force", "as_read"]),
        }),
        z.object({ mint: z.string(), unit: z.literal("not_read") }),
      ]),
    )
    .optional(),
});

const marketPrice = z.object({
  price: decimal,
  rule: z.enum(["prev_close", "own_open", "nearest"]),
  candleTimestamp: z.number().int(),
  ageSeconds: z.number().int().nullable(),
  /** The candle's low and high. Absent in answers made before they were kept. */
  low: decimal.optional(),
  high: decimal.optional(),
});

const networkFee = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("priced"),
    lamports: z.string(),
    solBenchmark: marketPrice,
    /** The pool whose candles gave the SOL price. */
    solPool: z.object({ address: z.string(), name: z.string() }),
    usd: decimal,
    /** The base and priority parts in lamports and in USD at `solBenchmark`. Null when the signatures were not read. */
    parts: z
      .object({ baseLamports: z.string(), priorityLamports: z.string(), baseUsd: decimal, priorityUsd: decimal })
      .nullish(),
  }),
  z.object({ status: z.literal("counted_on_another_swap"), lamports: z.string() }),
  z.object({ status: z.literal("unavailable"), reason: z.enum(["unknown_lamports", "rpc_limited"]) }),
]);

const thinLiquidity = z.object({
  flagged: z.boolean().nullable(),
  tradeShare: decimal.nullable(),
  poolLiquidityUsd: decimal.nullable(),
  threshold: decimal,
});

const unreliableReason = z.discriminatedUnion("rule", [
  z.object({
    rule: z.literal("stale_price"),
    side: z.enum(["sold_token", "bought_token"]),
    ageSeconds: z.number().int().nullable(),
    maxAgeSeconds: z.number().int(),
  }),
  z.object({
    rule: z.literal("far_fill"),
    deviationBps: decimal,
    maxPriceDeviationBps: z.number().int(),
  }),
]);

/** Every figure of a swap that has a market price; the rows that are not in the totals carry them too. */
const costFields = z.object({
  swap,
  fillPrice: decimal,
  soldBenchmark: marketPrice,
  boughtBenchmark: marketPrice,
  valueIn: decimal,
  valueOut: decimal,
  priceCost: decimal,
  networkFee,
  totalCost: decimal,
  costBps: decimal,
  thinLiquidity,
  deviation: z.object({ bps: decimal, maxBps: z.number().int(), flagged: z.boolean() }),
});

/** One swap of the report: priced, or why it is not. The check of one transaction answers the same row. */
export const reportRowSchema = z.discriminatedUnion("status", [
  costFields.extend({ status: z.literal("priced") }),
  costFields.extend({ status: z.literal("unreliable_market_price"), reasons: z.array(unreliableReason).readonly() }),
  z.object({
    status: z.literal("no_market_price"),
    swap,
    missing: z.array(z.enum(["sold_token", "bought_token", "sol"])).readonly(),
  }),
  z.object({ status: z.literal("invalid_amount"), swap }),
  z.object({ status: z.literal("multiplier_not_read"), swap, mints: z.array(z.string()).readonly() }),
  z.object({ status: z.literal("budget_exhausted"), swap }),
]);

const costTotals = z.object({
  swaps: z.number().int(),
  valueIn: decimal,
  priceCost: decimal,
  networkFee: decimal,
  totalCost: decimal,
  costBps: decimal,
  assumedUnitSwaps: z.number().int(),
  assumedUnitBound: decimal,
});
const keyedTotals = costTotals.extend({ key: z.string() });
const poolTotals = keyedTotals.extend({
  token: z.string(),
  /** The other token of the pool, as the wallet's swaps in it show: with `token`, the pair's name. */
  pairedWith: z.string(),
  dex: z.string(),
  /** The pool's reserve as Coingecko reports it today, not at the time of the swaps. */
  poolLiquidityUsd: decimal.nullable(),
});

const totals = z.object({
  overall: costTotals,
  byToken: z.array(keyedTotals),
  byVenue: z.array(keyedTotals),
  byDay: z.array(keyedTotals),
  byPool: z.array(poolTotals),
  swapsWithoutMarketPrice: z.number().int(),
  swapsWithUnreliableMarketPrice: z.number().int(),
  unreliableNetworkFee: decimal,
  /** `overall.networkFee` as base and priority fee, in USD; `unsplit` is the fee of the swaps whose signatures were not read. */
  networkFeeParts: z.object({ base: decimal, priority: decimal, unsplit: decimal }).optional(),
  /** Sum of the total cost of the unreliable swaps: what is not in `overall`. */
  unreliableTotalCost: decimal,
  swapsWithInvalidAmount: z.number().int(),
  /** Swaps of a Token-2022 mint that could not be read: not priced, in no total. */
  swapsMultiplierNotRead: z.number().int(),
  /** The distinct mints a reload has to read again. */
  mintsMultiplierNotRead: z.number().int(),
  /** Swaps the report did not read the market of, because it spent its Coingecko call budget: not priced, in no total. */
  swapsBudgetExhausted: z.number().int(),
  swapsWithoutNetworkFee: z.number().int(),
  swapsNetworkFeeRpcLimited: z.number().int(),
  transactionsNetworkFeeRpcLimited: z.number().int(),
  excludedAnomalous: z.number().int(),
});

export const reportSourceSchema = z.object({
  provider: z.enum(["coingecko", "solana", "angler"]),
  endpoint: z.string(),
  note: z.string(),
});

export const walletReportSchema = z.object({
  wallet: z.string(),
  /** The Coingecko network id the report was read for: the pool pages of the rows are on it. */
  network: z.string(),
  mode: z.enum(["live", "demo"]),
  /** UTC minutes, `YYYY-MM-DDTHH:MM`, as sent to Coingecko. */
  window: z.object({ from: z.string(), to: z.string() }),
  /** The newest Coingecko read of the report (`provenance.coingecko.newestReadAt`, else `readAt`): no swap is newer. Kept for the swap card's own-cost line, which reads it. */
  dataAsOf: z.string(),
  /** Where each kind of figure was read and when: the page says it next to the figures. */
  provenance: z.object({ coingecko: provenanceSchema, solana: provenanceSchema, angler: provenanceSchema }),
  counts: z.object({
    tradesRead: z.number().int(),
    /** Trades that are not anomalous: the rows of the report. Anomalous ones are counted in `totals`. */
    swaps: z.number().int(),
    /** The wallet has more trades in the window than one report reads. */
    truncated: z.boolean(),
    /** Coingecko calls this report sent (the news of Angler and the Solana RPC are not counted), of at most `REPORT_MAX_COINGECKO_CALLS`. */
    coingeckoCalls: z.number().int(),
  }),
  /** True while the server reads, in the background, the fees the Solana RPC limited: the page asks for the report again. Set by the route when it answers. */
  feesFilling: z.boolean(),
  rows: z.array(reportRowSchema),
  totals,
  /** The cost levels the page colours a cost rate by, in bps: below `mediumBps` low, up to `highBps` medium, above it high (the swap card's levels). */
  costLevels: z.object({ mediumBps: z.number(), highBps: z.number() }),
  /** The symbol of each token of the swaps, by address, where Coingecko names one. A token with no symbol is not here. */
  tokenSymbols: z.record(z.string(), z.string()),
  /** The news before each swap and what the delay cost. Unavailable when the news could not be read: the rest still holds. */
  latency: latencySchema,
  /** Where each kind of price comes from, so a row can be redone. */
  sources: z.object({
    marketPrice: reportSourceSchema,
    solPrice: reportSourceSchema,
    networkFee: reportSourceSchema,
    poolLiquidity: reportSourceSchema,
    executedPrice: reportSourceSchema,
    publicationPrice: reportSourceSchema,
    news: reportSourceSchema,
  }),
});

export type WalletReport = z.infer<typeof walletReportSchema>;
export type ReportRow = WalletReport["rows"][number];

export const reportUrl = (wallet: string): string => `/api/report/${encodeURIComponent(wallet)}`;
