import { z } from "zod";
import { provenanceSchema } from "@/lib/shared/provenance";
import { reportRowSchema, reportSourceSchema } from "../schema/report-schema";

// The JSON of GET /api/report/tx/[signature]. The page parses it with this schema and takes its types from here.
// Every amount, price and sum is a decimal string, never a JSON number.

const decimal = z.string();

/** One side of the swap, in token units (decimals applied). */
const leg = z.object({ address: z.string(), amount: decimal });

const pool = z.object({ address: z.string(), dex: z.string() });

/** Why the swap has no cost, when it has none: the row of the wallet report says the rest. */
const unpriced = z.discriminatedUnion("status", [
  /** Coingecko lists no trade of this transaction for the signer, so no pool prices it. */
  z.object({ status: z.literal("no_trade") }),
  /** The RPC gave no block time, so there is no minute to read a market price at. */
  z.object({ status: z.literal("no_block_time") }),
  /** A side is a Token-2022 mint whose wallet amount is the raw amount times a multiplier, or one whose mint could not be read. */
  z.object({ status: z.literal("unit_not_settled"), mints: z.array(z.string()) }),
]);

const outcome = z.discriminatedUnion("kind", [
  /** The transaction failed on chain: it paid its fee and swapped nothing. */
  z.object({ kind: z.literal("failed") }),
  /** No signer has one token out and one token in. Every change of the signers, signed (negative: paid). */
  z.object({
    kind: z.literal("not_swap"),
    changes: z.array(z.object({ owner: z.string(), address: z.string(), amount: decimal })),
  }),
  z.object({
    kind: z.literal("swap"),
    signer: z.string(),
    /** The signer is the fee payer. A relayer can pay the fee of another signer's swap. */
    signerPaidFee: z.boolean(),
    sold: leg,
    bought: leg,
    /** SOL the signer gained (positive) or paid beside a swap of two other tokens: not in the swap's amounts. */
    otherSol: decimal.nullable(),
    pools: z.object({ sold: pool.nullable(), bought: pool.nullable() }),
    pricing: z.union([reportRowSchema, unpriced]),
  }),
]);

export const txReportSchema = z.object({
  signature: z.string(),
  network: z.string(),
  mode: z.enum(["live", "demo"]),
  /** Unix seconds of the block. */
  blockTime: z.number().int().nullable(),
  feePayer: z.string(),
  /** Null when the answer has no signatures: the fee is then not split. */
  signatureCount: z.number().int().nullable(),
  /** `meta.fee` of the transaction in lamports, and its base (5000 lamports per signature) and priority parts. */
  networkFee: z.object({
    lamports: z.string(),
    baseLamports: z.string().nullable(),
    priorityLamports: z.string().nullable(),
  }),
  /** The cost levels the page colours a cost rate by, in bps, as in the wallet report. */
  costLevels: z.object({ mediumBps: z.number(), highBps: z.number() }),
  /** The symbol of each token of the swap's pools, by address, where Coingecko names one. */
  tokenSymbols: z.record(z.string(), z.string()),
  provenance: z.object({ coingecko: provenanceSchema, solana: provenanceSchema }),
  sources: z.object({
    marketPrice: reportSourceSchema,
    solPrice: reportSourceSchema,
    networkFee: reportSourceSchema,
    poolLiquidity: reportSourceSchema,
  }),
  outcome,
});

export type TxReport = z.infer<typeof txReportSchema>;
export type TxSwapOutcome = Extract<TxReport["outcome"], { kind: "swap" }>;

export const txReportUrl = (signature: string): string => `/api/report/tx/${encodeURIComponent(signature)}`;
