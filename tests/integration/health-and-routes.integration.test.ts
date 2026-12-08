import { describe, expect, it, vi } from "vitest";
import { useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, loadRoute } from "./support/routes";

describe("GET /api/health", () => {
  it("answers ok from a copy of .env.example and calls no upstream", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const answer = await answerOf((await loadRoute("health")).GET());
    expect(answer).toMatchObject({ status: 200, body: { status: "ok" } });
    expect(calls).toEqual([]);
  });

  it("fails when the environment is invalid, so a bad deploy is never healthy", async () => {
    useDemoEnv();
    vi.stubEnv("SOLANA_RPC_URL", "");
    const { GET } = await loadRoute("health");
    expect(() => GET()).toThrow(/Invalid environment: SOLANA_RPC_URL/);
  });
});
