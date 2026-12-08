import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, loadRoute, ROUTE_LOADERS } from "./support/routes";

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return entry.name === "route.ts" ? [path.relative(path.join(process.cwd(), "app", "api"), path.dirname(full))] : [];
  });
}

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

describe("the route handlers", () => {
  it("are all covered by this layer: a route added under app/api needs a loader and tests", () => {
    expect(routeFiles(path.join(process.cwd(), "app", "api")).sort()).toEqual(Object.keys(ROUTE_LOADERS).sort());
  });
});
