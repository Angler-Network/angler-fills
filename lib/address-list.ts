import { isAddress } from "@solana/kit";
import { z } from "zod";

export const solanaAddress = z.string().refine((value): boolean => isAddress(value), "a Solana address");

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
