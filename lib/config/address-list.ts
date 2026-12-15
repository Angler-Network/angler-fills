import { isAddress } from "@solana/kit";
import { z } from "zod";

export const solanaAddress = z.string().refine((value): boolean => isAddress(value), "must be a Solana address");

/** A comma separated list of Solana addresses, at least one. */
export const addressList = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item !== ""),
  )
  .pipe(z.array(solanaAddress).min(1));

export type LabelledAddress = { label: string | null; address: string };

/**
 * A comma separated list of `label:address` pairs, at least one. A bare address has no label. A label is plain text
 * without a comma or a colon, so the last colon splits the pair.
 */
export const labelledAddressList = (max: number) =>
  z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== "")
        .map((item): { label: string | null; address: string } => {
          const colon = item.lastIndexOf(":");
          return colon === -1
            ? { label: null, address: item }
            : { label: item.slice(0, colon).trim() || null, address: item.slice(colon + 1).trim() };
        }),
    )
    .pipe(
      z
        .array(z.object({ label: z.string().nullable(), address: solanaAddress }))
        .min(1)
        .max(max),
    );
