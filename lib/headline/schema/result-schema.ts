import { z } from "zod";
import type { BacktestResult } from "../types";

// The shape of `BacktestResult` as the route sends it. `satisfies` keeps it equal to the engine's type.

const decimal = z.string();
const unixSeconds = z.number().int();

const pricePoint = z.object({ candleTime: unixSeconds, price: decimal });

const legCost = z.object({ sizeUsd: decimal, impactFraction: decimal, impactUsd: decimal });

const networkFee = z.object({
  lamports: z.number().int(),
  usdPerLeg: decimal.nullable(),
  solPriceUsd: decimal.nullable(),
});

const costEstimate = z.object({
  sizeUsd: decimal,
  poolLiquidityUsd: decimal,
  liquidityAsOf: z.literal("today"),
  impactSource: z.enum(["quote", "pool_model"]),
  networkFee,
  entry: legCost,
  exit: legCost,
  totalUsd: decimal,
  estimatedCostBps: decimal,
  limitBps: decimal,
});

const realisedCost = z.object({ entry: legCost, exit: legCost, totalUsd: decimal, totalBps: decimal });

const tradeBase = { newsId: z.string(), ingestedAt: unixSeconds, importanceScore: z.number() };

const pricedTrade = z.object({
  ...tradeBase,
  status: z.enum(["taken", "blocked_by_cost", "blocked_no_edge"]),
  entry: pricePoint,
  exit: pricePoint,
  grossReturn: decimal,
  grossUsd: decimal,
  estimate: costEstimate,
  realisedCost,
  netUsd: decimal,
  netReturn: decimal,
});

const noPriceTrade = z.object({
  ...tradeBase,
  status: z.literal("no_price"),
  missing: z.enum(["entry", "exit"]),
  entry: pricePoint.nullable(),
});

const skippedLateTrade = z.object({ ...tradeBase, status: z.literal("skipped_late") });

const skippedOverlapTrade = z.object({
  ...tradeBase,
  status: z.literal("skipped_overlap"),
  openTradeNewsId: z.string(),
  openUntil: unixSeconds,
});

const totals = z.object({
  newsItems: z.number().int(),
  duplicateNews: z.number().int(),
  belowImportance: z.number().int(),
  taken: z.number().int(),
  blockedByCost: z.number().int(),
  blockedNoEdge: z.number().int(),
  noPrice: z.number().int(),
  skippedLate: z.number().int(),
  skippedOverlap: z.number().int(),
  grossPnlUsd: decimal,
  costUsd: decimal,
  netPnlUsd: decimal,
  winners: z.number().int(),
  hitRate: decimal.nullable(),
});

const edge = z.object({
  n: z.number().int(),
  minSample: z.number().int(),
  medianMoveBps: decimal.nullable(),
  holdingMinutes: z.number().int(),
  costBps: decimal,
  verdict: z.enum(["edge", "no_edge", "not_checked"]),
});

export const backtestResultSchema = z.object({
  rule: z.object({
    token: z.string(),
    side: z.enum(["buy", "sell"]),
    minImportance: z.number(),
    keyword: z.string(),
    sizeUsd: decimal,
    holdingMinutes: z.number().int(),
    maxCostBps: decimal,
  }),
  pool: z.object({ address: z.string(), liquidityUsd: decimal }),
  maxGapMinutes: z.number().int(),
  trades: z.array(z.union([pricedTrade, noPriceTrade, skippedLateTrade, skippedOverlapTrade])),
  totals,
  edge,
}) satisfies z.ZodType<BacktestResult>;
