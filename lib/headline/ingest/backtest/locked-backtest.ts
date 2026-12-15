import "server-only";
import { type AppConfig, getConfig } from "@/lib/config/config";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { lockRule } from "@/lib/headline/rule-lock/lock-rule";
import type { Rule } from "@/lib/headline/types";
import { buildBacktest } from "./build-backtest";

/** Locks the rule first and then builds its result, so the memo is older than every read of the result. */
export async function lockedBacktest(rule: Rule, config: AppConfig = getConfig()): Promise<BacktestResponse> {
  const lock = await lockRule(rule, config);
  return { ...(await buildBacktest(rule, config)), lock };
}
