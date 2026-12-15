import type Decimal from "decimal.js";
import { z } from "zod";
import { parseDecimal } from "@/lib/shared/money";
import { HOLDING_MINUTES_MAX, IMPORTANCE_MAX, IMPORTANCE_MIN, KEYWORD_MAX_LENGTH, type Rule } from "../types";

function decimalString(accepts: (value: Decimal) => boolean, message: string) {
  return z.string().refine((text) => {
    try {
      return accepts(parseDecimal(text));
    } catch {
      return false;
    }
  }, message);
}

export const ruleSchema = z.object({
  token: z.string().min(1),
  side: z.enum(["buy", "sell"]),
  minImportance: z.number().min(IMPORTANCE_MIN).max(IMPORTANCE_MAX),
  sizeUsd: decimalString((value) => value.gt(0), "must be a decimal above 0"),
  keyword: z.string().trim().max(KEYWORD_MAX_LENGTH),
  holdingMinutes: z.number().int().positive().max(HOLDING_MINUTES_MAX),
  maxCostBps: decimalString((value) => value.gte(0), "must be a decimal at or above 0"),
}) satisfies z.ZodType<Rule>;
