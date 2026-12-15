import type { AppConfig } from "@/lib/config/config";
import type { Rule } from "@/lib/headline/types";

/** The page's default rule on the default token: what the Headline Orders page opens with. */
export function defaultRule(config: AppConfig): Rule {
  const { defaults } = config.headline;
  return {
    token: config.defaultTokenMint,
    side: "buy",
    minImportance: defaults.minImportance,
    keyword: "",
    sizeUsd: defaults.sizeUsd,
    holdingMinutes: defaults.holdingMinutes,
    maxCostBps: defaults.maxCostBps,
  };
}
