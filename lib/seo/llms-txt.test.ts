import { describe, expect, it } from "vitest";
import { API_ERRORS } from "@/lib/api/errors/error-codes";
import { mcpToolDocs } from "@/lib/mcp/tool-docs";
import { REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { apiRouteDocs } from "./api-docs/api-docs";
import { buildLlmsTxt } from "./llms-txt";
import { buildRobotsTxt } from "./robots-txt";

const BASE = "https://app.example.test";
const routes = apiRouteDocs({
  token: REPORT_USDC,
  solMint: REPORT_SOL,
  searchText: "USDC",
  wallet: "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS",
  rule: { minImportance: 20, sizeUsd: "1000", holdingMinutes: 60, maxCostBps: "100" },
});
const text = buildLlmsTxt({
  baseUrl: BASE,
  routes,
  rules: { marketPriceMaxGapMinutes: 15, thinLiquidityTradeShare: "0.01", newsDays: 180 },
  rateLimit: {
    windowSeconds: 60,
    maxClients: 100,
    clientIpHeader: undefined,
    limits: { report: 6, swap: 30, backtest: 6, gauge: 10, arm: 12, guard: 6, spot: 60, pretrade: 30 },
    reportCachedPerClient: 60,
    reportBuildsGlobal: 3,
  },
});

describe("llms.txt", () => {
  it("follows the llmstxt.org shape: a title, a summary, then sections of links", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("# Angler Fills");
    expect(lines[2]).toMatch(/^> .{40,}/);
    expect(lines.filter((line) => line.startsWith("# "))).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith("## "))).toEqual([
      "## API",
      "## MCP",
      "## Rules of the numbers",
      "## Errors",
      "## Limits and attribution",
      "## Pages",
      "## Optional",
    ]);
  });

  it("gives each read route with a working example URL, the OpenAPI document and the attribution", () => {
    for (const route of routes) expect(text).toContain(`](${BASE}${route.example})`);
    expect(text).toContain(`${BASE}/openapi.json`);
    expect(text).toContain('"Data by CoinGecko"');
    expect(text).toContain('"News by Angler"');
  });

  it("documents the MCP endpoint with its tools, their inputs and a client configuration", () => {
    expect(text).toContain(`${BASE}/mcp`);
    for (const [name, { inputs }] of Object.entries(mcpToolDocs(180)))
      expect(text).toContain(`\`${name}(${inputs.join(", ")})\``);
    expect(text).toContain(`"url": "${BASE}/mcp"`);
  });

  it("states the rules of the numbers with this deployment's settings, and lists every error code with its status", () => {
    expect(text).toContain("`ingestedAt`");
    expect(text).toContain("within 15 minutes");
    expect(text).toContain("last 180 days");
    for (const [code, { status }] of Object.entries(API_ERRORS))
      expect(text).toContain(`- \`${code}\` (HTTP ${status})`);
    expect(text).toContain("6 for the backtest");
    expect(text).toContain("60 for the spot routes");
  });
});

describe("robots.txt", () => {
  it("lets agents search and read the pages as input, forbids training, and points to the sitemap", () => {
    expect(buildRobotsTxt(BASE)).toBe(
      `User-agent: *\nContent-Signal: search=yes, ai-input=yes, ai-train=no\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`,
    );
  });
});
