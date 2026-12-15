import { z } from "zod";
import { HOURS_PER_DAY } from "@/lib/shared/time";
import { backtestQuerySchema } from "./schema/api";

/** Whole UTC hours, `from` included and `to` not: 6-10 is 06:00 to 09:59. */
export type UtcHours = { from: number; to: number };

/**
 * A comma list of rule query strings, as the page's link and the backtest route carry them, each checked with the
 * route's own schema. A comma inside a value is written %2C, as the page's links write it. Blank: no rule.
 */
export const ruleQueryList = z
  .string()
  .transform((text) =>
    text
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== ""),
  )
  .pipe(
    z.array(
      z
        .string()
        .transform((query) => Object.fromEntries(new URLSearchParams(query)))
        .pipe(backtestQuerySchema),
    ),
  );

/** `from-to` in whole UTC hours, such as "6-10": the first before the second. */
export const utcHoursSchema = z
  .string()
  .regex(/^\d{1,2}-\d{1,2}$/, "must be from-to in whole UTC hours, such as 6-10")
  .transform((text) => {
    const [from, to] = text.split("-").map(Number);
    return { from, to };
  })
  .pipe(
    z
      .object({ from: z.number().int().min(0), to: z.number().int().max(HOURS_PER_DAY) })
      .refine(({ from, to }) => from < to, "the first hour must be before the second"),
  );
