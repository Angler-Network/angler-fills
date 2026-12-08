import { beforeEach, describe, expect, it, vi } from "vitest";
import { guardInputsSchema } from "@/lib/headline/arm/api";
import { USDC } from "@/lib/solana/tokens";
import { JUP, SOL } from "./support/addresses";
import { COINGECKO_BASE_PATH, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import { coingeckoFromFixtures, installUpstreams, jsonResponse } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const NOW = new Date("2026-12-08T15:03:15.000Z");
const POOLS_SENT_AT = new Date(NOW.getTime() - 10_000);
const PRICES_SENT_AT = new Date(NOW.getTime() - 40_000);
const PRICES = {
  data: {
    id: "x",
    type: "simple_token_price",
    attributes: { token_prices: { [USDC.mint]: "1.0002", [SOL]: "142.5" } },
  },
};

async function guardInputs() {
  const answer = await answerOf(
    await (await loadRoute("headline/guard")).GET(getRequest("/api/headline/guard", { token: JUP })),
  );
  expect(answer.status).toBe(200);
  return guardInputsSchema.parse(answer.body);
}

/** Coingecko answers from the fixtures; the prices are the one read no recording holds, so each test says what they do. */
function coingecko(prices: "answered" | "missing") {
  const fromFixtures = coingeckoFromFixtures(COINGECKO_BASE_PATH);
  return async (call: Parameters<typeof fromFixtures>[0]) => {
    if (call.url.pathname.includes("/token_price/")) {
      return prices === "answered"
        ? new Response(JSON.stringify(PRICES), {
            headers: { "content-type": "application/json", date: PRICES_SENT_AT.toUTCString() },
          })
        : jsonResponse({ status: { error_message: "no price" } }, 404);
    }
    const answer = await fromFixtures(call);
    return new Response(answer.body, {
      status: answer.status,
      headers: { "content-type": "application/json", date: POOLS_SENT_AT.toUTCString() },
    });
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

describe("GET /api/headline/guard: where the guard's inputs come from", () => {
  it("names the pools and the prices and says the inputs are as old as the older of the two reads", async () => {
    useLiveEnv();
    installUpstreams({ [HOSTS.coingecko]: coingecko("answered") });
    const inputs = await guardInputs();
    expect(inputs).toMatchObject({ payPriceUsd: "1.0002", solPriceUsd: "142.5" });
    expect(inputs.provenance).toMatchObject({
      source: "CG token pools + token prices",
      readAt: PRICES_SENT_AT.toISOString(),
      mode: "live",
    });
  });

  it("names the pools only, with their own time, when the price read fails", async () => {
    useLiveEnv();
    installUpstreams({ [HOSTS.coingecko]: coingecko("missing") });
    const inputs = await guardInputs();
    expect(inputs).toMatchObject({ payPriceUsd: null, solPriceUsd: null });
    expect(inputs.provenance).toMatchObject({ source: "CG token pools", readAt: POOLS_SENT_AT.toISOString() });
  });

  it("names the prices in demo mode exactly when the recording holds one", async () => {
    useDemoEnv();
    installUpstreams({});
    const inputs = await guardInputs();
    const hasPrice = inputs.payPriceUsd !== null || inputs.solPriceUsd !== null;
    expect(inputs.provenance.source.includes("token prices")).toBe(hasPrice);
    expect(inputs.provenance.mode).toBe("demo");
  });
});
