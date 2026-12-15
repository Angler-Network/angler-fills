import "server-only";
import type { CallToolResult } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { apiFailure } from "@/lib/api/errors/api-error";
import { describeError } from "@/lib/api/errors/describe-error";
import { toCoingeckoFailure } from "@/lib/coingecko/http";
import type { AppConfig } from "@/lib/config/config";
import { estimateSwapCost } from "@/lib/headline/engine/cost";
import type { GuardInputs } from "@/lib/headline/arm/api";
import { readGuardInputs } from "@/lib/headline/ingest/guard-inputs";
import { BPS_SCALE, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import { costLevel } from "@/lib/pretrade/cost-level";
import { flagThinLiquidity } from "@/lib/shared/market/thin-liquidity";
import { limitToolCall } from "./limits";
import { isFailure, resolveToken } from "./resolve-token";
import type { swapCostInput, swapCostOutput } from "./schemas";
import { ATTRIBUTION } from "./schemas";
import { sourceOf, swapPageUrl } from "./sources";
import { toolFailure, toolOk } from "./tool-result";

type PricedPool = NonNullable<GuardInputs["pool"]> & { reserveInUsd: string };

/** The pool a swap is priced on, as the guard and the backtest price it: the deepest credible pool, else the main pool. Null without a liquidity figure. */
function pricedPool(inputs: GuardInputs): PricedPool | null {
  const pool = inputs.costPool ?? inputs.pool;
  if (pool?.reserveInUsd == null || !parseDecimal(pool.reserveInUsd).gt(0)) return null;
  return { ...pool, reserveInUsd: pool.reserveInUsd };
}

/** One swap now: the engine's impact of the size on the pool's liquidity plus the network fee, as the guard and the backtest price a leg. */
export function swapCostResult(
  input: z.infer<typeof swapCostInput>,
  token: { mint: string; symbol: string | null },
  inputs: GuardInputs,
  pool: PricedPool,
  config: AppConfig,
  origin: string,
): z.infer<typeof swapCostOutput> {
  const estimate = estimateSwapCost(input.size_usd, pool.reserveInUsd, {
    networkFeeLamports: inputs.networkFeeLamports,
    solPriceUsd: inputs.solPriceUsd,
  });
  const size = parseDecimal(input.size_usd);
  const thin = flagThinLiquidity(size, pool.reserveInUsd, inputs.thinLiquidityTradeShare);
  return {
    token,
    side: input.side,
    size_usd: toDecimalString(size),
    cost_usd: estimate.totalUsd,
    cost_bps: estimate.totalBps,
    price_impact_bps: toDecimalString(parseDecimal(estimate.leg.impactFraction).times(BPS_SCALE)),
    network_fee_usd: estimate.networkFee.usdPerLeg,
    pool_share_bps: toDecimalString(ratioToBps(size, parseDecimal(pool.reserveInUsd))),
    thin_pool: thin.flagged === true,
    cost_level: costLevel(estimate.totalBps, thin.flagged === true, config.swap.costLevels),
    pool: { address: pool.address, name: pool.name, dex: pool.dex, liquidity_usd: pool.reserveInUsd },
    read_at: inputs.provenance.readAt,
    sources: [sourceOf("CoinGecko", inputs.provenance)],
    attribution: ATTRIBUTION,
    page_url: swapPageUrl(origin, token.mint),
  };
}

export async function swapCostTool(
  input: z.infer<typeof swapCostInput>,
  request: Request,
  config: AppConfig,
  origin: string,
): Promise<CallToolResult> {
  const limited = limitToolCall(request, "pretrade");
  if (limited !== null) return toolFailure(limited);
  try {
    const token = await resolveToken(input.token, config);
    if (isFailure(token)) return toolFailure(token);
    const inputs = await readGuardInputs(token.mint, config);
    const pool = pricedPool(inputs);
    if (pool === null) {
      return toolFailure(
        apiFailure(
          inputs.pool === null ? "no_pool" : "no_liquidity",
          "The token's pool has no liquidity figure to price a swap on.",
        ),
      );
    }
    return toolOk(swapCostResult(input, token, inputs, pool, config, origin));
  } catch (error) {
    console.error("mcp swap cost failed:", describeError(error));
    return toolFailure(toCoingeckoFailure(error));
  }
}
