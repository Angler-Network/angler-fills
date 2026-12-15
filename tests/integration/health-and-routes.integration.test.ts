import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { apiErrorSchema } from "@/lib/api/errors/error-body";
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

describe("an /api path no route owns", () => {
  it.each([
    ["GET", "/api/nope"],
    ["GET", "/api/report/wallet/extra"],
    ["POST", "/api/swap/nope"],
    ["PUT", "/api/headline"],
    ["PATCH", "/api/spot"],
    ["DELETE", "/api/x/y/z"],
  ] as const)("answers %s %s with the JSON not_found envelope and 404", async (method, path) => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const route = await loadRoute("[...path]");
    const answer = await answerOf(await route[method](new NextRequest(`http://localhost:3000${path}`, { method })));
    expect(answer.status).toBe(404);
    expect(apiErrorSchema.parse(answer.body)).toEqual({
      error: "not_found",
      message: `No API route answers ${path}.`,
    });
    expect(calls).toEqual([]);
  });
});
