import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/endpoints/report-requests";
import { backtestInput, reportInput, swapCostInput } from "./schemas";

/** One tool of the MCP endpoint, as the server lists it and `llms.txt` describes it. */
export type McpToolDoc = {
  title: string;
  description: string;
  /** The names of the input fields, in order. */
  inputs: string[];
};

export type McpToolName = "backtest_headline_rule" | "wallet_execution_report" | "swap_cost_estimate";

export function mcpToolDocs(newsDays: number): Record<McpToolName, McpToolDoc> {
  return {
    backtest_headline_rule: {
      title: "Backtest a headline rule",
      description: `Backtest a news-triggered Solana order on the last ${newsDays} days of Angler headlines and CoinGecko minute candles. Returns totals with sample size, the median move after the news and the round-trip cost estimate.`,
      inputs: Object.keys(backtestInput.shape),
    },
    wallet_execution_report: {
      title: "Audit a wallet's execution",
      description: `What a Solana wallet paid in slippage and fees on its DEX swaps of the last ${WALLET_WINDOW_DAYS} days, against the pool's arrival price. A wallet whose report is not cached takes about 20 seconds.`,
      inputs: Object.keys(reportInput.shape),
    },
    swap_cost_estimate: {
      title: "Estimate the cost of a swap",
      description:
        "Expected cost of a swap now: price impact against the main pool, its share of the pool and the cost level.",
      inputs: Object.keys(swapCostInput.shape),
    },
  };
}
