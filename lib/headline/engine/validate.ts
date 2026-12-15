import { parseDecimal } from "@/lib/shared/money";
import { HeadlineInputError } from "./errors";
import { ruleSchema } from "../schema/rule";
import type { CostParams, Pool, Rule } from "../types";

function decimalIssue(
  name: string,
  value: string,
  accepts: (parsed: ReturnType<typeof parseDecimal>) => boolean,
  need: string,
) {
  try {
    return accepts(parseDecimal(value)) ? [] : [`${name}: ${need}`];
  } catch {
    return [`${name}: ${need}`];
  }
}

function nonNegativeInteger(name: string, value: number): string[] {
  return Number.isInteger(value) && value >= 0 ? [] : [`${name}: an integer at or above 0`];
}

/**
 * Checks everything the cost and the backtest compute from, and returns the parsed rule. Throws `HeadlineInputError`
 * with all issues at once. `maxGapMinutes` is checked only when given.
 */
export function validateInput(rule: unknown, pool: Pool, params: CostParams, maxGapMinutes?: number): Rule {
  const parsed = ruleSchema.safeParse(rule);
  const issues = [
    ...(parsed.success ? [] : parsed.error.issues.map((issue) => `rule.${issue.path.join(".")}: ${issue.message}`)),
    ...decimalIssue("pool.liquidityUsd", pool.liquidityUsd, (value) => value.gte(0), "a decimal at or above 0"),
    ...nonNegativeInteger("cost.networkFeeLamports", params.networkFeeLamports),
    ...(params.solPriceUsd === null
      ? []
      : decimalIssue("cost.solPriceUsd", params.solPriceUsd, (value) => value.gt(0), "null or a decimal above 0")),
    ...(params.quotedImpact === null
      ? []
      : decimalIssue(
          "cost.quotedImpact",
          params.quotedImpact,
          (value) => value.gte(0) && value.lt(1),
          "null or a decimal from 0 up to 1",
        )),
    ...(params.quotedExitImpact == null
      ? []
      : decimalIssue(
          "cost.quotedExitImpact",
          params.quotedExitImpact,
          (value) => value.gte(0) && value.lt(1),
          "null or a decimal from 0 up to 1",
        )),
    ...(maxGapMinutes === undefined ? [] : nonNegativeInteger("maxGapMinutes", maxGapMinutes)),
  ];
  if (!parsed.success || issues.length > 0) throw new HeadlineInputError(issues);
  return parsed.data;
}
