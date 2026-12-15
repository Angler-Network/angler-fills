import "server-only";
import { McpServer } from "@modelcontextprotocol/server";
import { getConfig } from "@/lib/config/config";
import { siteOrigin } from "@/lib/seo/api-docs/read-docs";
import { backtestTool } from "./backtest-tool";
import { reportTool } from "./report-tool";
import { backtestInput, backtestOutput, reportInput, reportOutput, swapCostInput, swapCostOutput } from "./schemas";
import { swapCostTool } from "./swap-cost-tool";
import { mcpToolDocs } from "./tool-docs";

const SERVER_INFO = { name: "angler-fills", version: "1.0.0" } as const;

const INSTRUCTIONS =
  "Read-only tools over the data of Angler Fills: a news-triggered order backtest, a wallet's execution report and the cost of a swap. " +
  "No tool signs, sends or holds anything. Amounts are decimal strings with the unit in the field name. " +
  "Figures named *_bps keep 4 decimals and *_usd 6. Every result names its sources with read times and carries the attribution 'Data by CoinGecko'. A failed call is JSON: { error, message, fields? }.";

/** Nothing here changes anything: the tools only read, and may be repeated. */
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

/**
 * One server for one request: the endpoint holds no session. A tool reads the same server modules as the API routes and
 * counts against the same limits for the client that sent `request`.
 */
export function createAnglerMcpServer(request: Request): McpServer {
  const config = getConfig();
  const origin = siteOrigin(config);
  const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });
  const docs = mcpToolDocs(config.headline.newsDays);
  server.registerTool(
    "backtest_headline_rule",
    {
      title: docs.backtest_headline_rule.title,
      description: docs.backtest_headline_rule.description,
      inputSchema: backtestInput,
      outputSchema: backtestOutput,
      annotations: READ_ONLY,
    },
    (input) => backtestTool(input, request, config, origin),
  );
  server.registerTool(
    "wallet_execution_report",
    {
      title: docs.wallet_execution_report.title,
      description: docs.wallet_execution_report.description,
      inputSchema: reportInput,
      outputSchema: reportOutput,
      annotations: READ_ONLY,
    },
    (input) => reportTool(input, request, origin),
  );
  server.registerTool(
    "swap_cost_estimate",
    {
      title: docs.swap_cost_estimate.title,
      description: docs.swap_cost_estimate.description,
      inputSchema: swapCostInput,
      outputSchema: swapCostOutput,
      annotations: READ_ONLY,
    },
    (input) => swapCostTool(input, request, config, origin),
  );
  return server;
}
