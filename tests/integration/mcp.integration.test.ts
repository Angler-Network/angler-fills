import { beforeEach, describe, expect, it, vi } from "vitest";
import { readManifest } from "@/lib/coingecko/recording/manifest";
import { backtestResponseSchema } from "@/lib/headline/schema/api";
import { backtestResult } from "@/lib/mcp/backtest-tool";
import { roundFigures } from "@/lib/mcp/round-figures";
import { reportResult } from "@/lib/mcp/report-tool";
import { guardInputsSchema } from "@/lib/headline/arm/api";
import { walletReportSchema } from "@/lib/report/schema/report-schema";
import { sampleAddress } from "@/tests/support/solana-samples";
import { JUP } from "./support/addresses";
import { EXAMPLE, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import { plainMintRpc } from "./support/fake-rpc";
import { installUpstreams, jsonResponse } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const ORIGIN = new URL(EXAMPLE["PUBLIC_APP_URL"] ?? "").origin;
const RULE = { token: JUP, minImportance: "20", sizeUsd: "1000", holdingMinutes: "60", maxCostBps: "100" };

type ToolResult = { isError?: boolean; content: { text: string }[]; structuredContent?: Record<string, unknown> };

/** The route loaded once, and a client that speaks to it as an MCP client does: one JSON-RPC request, one answer. */
async function connect() {
  const { POST } = await loadRoute("mcp");
  let id = 0;
  const call = async (method: string, params?: unknown) => {
    const response = await POST(
      new Request(`${ORIGIN}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: (id += 1), method, params }),
      }),
    );
    const text = await response.text();
    const data =
      text
        .split("\n")
        .find((line) => line.startsWith("data: "))
        ?.slice("data: ".length) ?? text;
    return (JSON.parse(data) as { result: unknown }).result;
  };
  return {
    list: () =>
      call("tools/list") as Promise<{
        tools: {
          name: string;
          description: string;
          inputSchema: { properties: object };
          annotations: { readOnlyHint: boolean };
        }[];
      }>,
    tool: (name: string, args: Record<string, unknown>) =>
      call("tools/call", { name, arguments: args }) as Promise<ToolResult>,
  };
}

beforeEach(() => {
  useDemoEnv();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("the MCP endpoint", () => {
  it("lists the three tools with their descriptions and input schemas, and every one only reads", async () => {
    installUpstreams({});
    const { tools } = await (await connect()).list();
    expect(tools.map(({ name }) => name).sort()).toEqual([
      "backtest_headline_rule",
      "swap_cost_estimate",
      "wallet_execution_report",
    ]);
    for (const tool of tools) {
      expect(tool.description).toMatch(/\S{3,} \S{3,}/);
      expect(Object.keys(tool.inputSchema.properties).length).toBeGreaterThan(0);
      expect(tool.annotations.readOnlyHint).toBe(true);
    }
  });

  it("backtests a rule with the figures of the API route, for a symbol as for a mint, with its sources and a link to the page", async () => {
    installUpstreams({});
    const api = backtestResponseSchema.parse(
      (await answerOf(await (await loadRoute("headline/backtest")).GET(getRequest("/api/headline/backtest", RULE))))
        .body,
    );
    const client = await connect();
    const input = { min_importance: 20, size_usd: "1000", holding_minutes: 60, max_cost_bps: "100" };
    const expected = roundFigures(backtestResult(api, ORIGIN));
    for (const token of [JUP, "JUP"]) {
      const answer = await client.tool("backtest_headline_rule", { token, ...input });
      expect(answer.isError).toBeUndefined();
      expect(answer.structuredContent).toEqual(expected);
      expect(JSON.parse(answer.content[0]?.text ?? "")).toEqual(expected);
    }
    expect(expected).toMatchObject({
      attribution: "Data by CoinGecko",
      page_url: expect.stringContaining("/headline?token="),
    });
    expect(expected.sources).toHaveLength(3);
  });

  it("reports a wallet with the figures of the API route", async () => {
    installUpstreams({});
    const { wallet } = await readManifest();
    const address = wallet?.address ?? "";
    const { GET } = await loadRoute("report/[wallet]");
    const api = walletReportSchema.parse(
      (
        await answerOf(
          await GET(getRequest(`/api/report/${address}`), { params: Promise.resolve({ wallet: address }) }),
        )
      ).body,
    );
    const answer = await (await connect()).tool("wallet_execution_report", { wallet: address });
    expect(answer.structuredContent).toEqual(roundFigures(reportResult(api, ORIGIN)));
    expect(answer.structuredContent).toMatchObject({ coverage: { swaps_in_totals: api.totals.overall.swaps } });
    expect((answer.structuredContent?.["most_expensive_swaps"] as unknown[]).length).toBeLessThanOrEqual(5);
  });

  it("estimates the cost of a swap against the cost pool the guard route names, the deepest credible pool", async () => {
    installUpstreams({});
    const guard = guardInputsSchema.parse(
      (await answerOf(await (await loadRoute("headline/guard")).GET(getRequest("/api/headline/guard", { token: JUP }))))
        .body,
    );
    const pool = guard.costPool;
    expect(pool).not.toBeNull();
    expect(Number(pool?.reserveInUsd)).toBeGreaterThanOrEqual(Number(guard.pool?.reserveInUsd));
    const answer = await (await connect()).tool("swap_cost_estimate", { token: JUP, side: "buy", size_usd: "1000" });
    expect(answer.structuredContent).toMatchObject({
      pool: { address: pool?.address, liquidity_usd: pool?.reserveInUsd },
      thin_pool: false,
      cost_level: "low",
      attribution: "Data by CoinGecko",
    });
    const big = await (await connect()).tool("swap_cost_estimate", { token: JUP, side: "sell", size_usd: "400000" });
    expect(big.structuredContent).toMatchObject({ thin_pool: true, cost_level: "high" });
  });

  it.each([
    ["a wallet that is no address", "wallet_execution_report", { wallet: "nope" }, "invalid_wallet"],
    ["a wallet with no recording", "wallet_execution_report", { wallet: sampleAddress(700) }, "no_demo_data"],
    [
      "a symbol the recording does not hold",
      "swap_cost_estimate",
      { token: "NOSUCHSYMBOLZZ", side: "buy", size_usd: "100" },
      "no_demo_data",
    ],
  ])("answers %s with the error shape of the API", async (_name, tool, args, code) => {
    installUpstreams({});
    const answer = await (await connect()).tool(tool, args);
    expect(answer.isError).toBe(true);
    expect(JSON.parse(answer.content[0]?.text ?? "")).toMatchObject({ error: code, message: expect.any(String) });
  });

  it("says no listed token has a symbol when the search finds none, and asks for the mint", async () => {
    useLiveEnv();
    installUpstreams({
      [HOSTS.coingecko]: () => jsonResponse({ data: [], included: [] }),
      [HOSTS.solanaRpc]: plainMintRpc,
    });
    const answer = await (
      await connect()
    ).tool("swap_cost_estimate", { token: "NOSUCHSYMBOLZZ", side: "buy", size_usd: "100" });
    expect(answer.isError).toBe(true);
    expect(JSON.parse(answer.content[0]?.text ?? "")).toMatchObject({
      error: "invalid_query",
      message: expect.stringContaining("Pass its mint address"),
      fields: { token: expect.any(String) },
    });
  });

  it("counts a tool call against the limit of the API route it reads like", async () => {
    vi.stubEnv("RATE_LIMIT_BACKTEST", "2");
    installUpstreams({});
    const client = await connect();
    const args = { token: JUP, min_importance: 20, size_usd: "1000", holding_minutes: 60, max_cost_bps: "100" };
    const answers = [
      await client.tool("backtest_headline_rule", args),
      await client.tool("backtest_headline_rule", args),
      await client.tool("backtest_headline_rule", args),
    ];
    expect(answers.map((answer) => answer.isError === true)).toEqual([false, false, true]);
    expect(JSON.parse(answers[2]?.content[0]?.text ?? "")).toMatchObject({ error: "rate_limited" });
  });
});
