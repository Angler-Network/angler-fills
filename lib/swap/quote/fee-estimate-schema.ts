import { z } from "zod";

/** The network fee a swap is expected to pay: the base fee and the priority fee the swap build adds, in lamports. */
export const networkFeeEstimateSchema = z.object({
  baseLamports: z.number().int().nonnegative(),
  priorityLamports: z.number().int().nonnegative(),
  lamports: z.number().int().nonnegative(),
  /** The compute unit limit the priority fee is counted at, and the price per unit in micro-lamports. */
  units: z.number().int().positive(),
  microLamports: z.number().int().nonnegative(),
});

export type NetworkFeeEstimate = z.infer<typeof networkFeeEstimateSchema>;
