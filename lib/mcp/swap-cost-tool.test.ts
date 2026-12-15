import { describe, expect, it } from "vitest";
import { parseConfig } from "@/lib/config/config";
import type { GuardInputs } from "@/lib/headline/arm/api";
import { REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { roundFigures } from "./round-figures";
import { swapCostResult } from "./swap-cost-tool";

const config = parseConfig(reportEnv);
const PROVENANCE = {
  source: "s",
  endpoint: "e",
  readAt: "2026-12-12T10:00:00.000Z",
  mode: "live",
  cacheSeconds: 60,
} as const;

const inputs = (liquidity: string, solPriceUsd: string | null) =>
  ({
    provenance: PROVENANCE,
    thinLiquidityTradeShare: "0.01",
    pool: { address: "pool-1", name: "JUP / SOL", dex: "Orca", reserveInUsd: liquidity },
    costPool: null,
    quoteReferenceUsd: "1",
    networkFeeLamports: 5000,
    payPriceUsd: "1",
    solPriceUsd,
  }) satisfies GuardInputs;

describe("swapCostResult", () => {
  it.each([
    // impact = 2S / (L + 2S) = 2000 / 1002000 = 19.9601 bps; the fee is 5000 lamports at 200 USD = 0.001 USD = 0.01 bps
    [
      "a small swap in a deep pool",
      "1000",
      "1000000",
      "200",
      { price_impact_bps: "19.9601", cost_bps: "19.9701", cost_level: "low", thin_pool: false, pool_share_bps: "10" },
    ],
    // 2 * 100000 / (1000000 + 200000) = 16.67% impact, and the swap is a tenth of the pool
    [
      "a swap a tenth of the pool",
      "100000",
      "1000000",
      "200",
      { price_impact_bps: "1666.6667", cost_level: "high", thin_pool: true, pool_share_bps: "1000" },
    ],
    [
      "a swap with no SOL price leaves the fee out",
      "1000",
      "1000000",
      null,
      { network_fee_usd: null, cost_bps: "19.9601" },
    ],
  ])("%s", (_name, size, liquidity, solPrice, expected) => {
    const result = swapCostResult(
      { token: REPORT_USDC, side: "buy", size_usd: size },
      { mint: REPORT_USDC, symbol: "USDC" },
      inputs(liquidity, solPrice),
      inputs(liquidity, solPrice).pool,
      config,
      "https://app.example.test",
    );
    expect(roundFigures(result)).toMatchObject({
      ...expected,
      attribution: "Data by CoinGecko",
      page_url: `https://app.example.test/swap?token=${REPORT_USDC}`,
    });
  });
});
