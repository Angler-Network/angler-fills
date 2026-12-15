import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { rateLimitEnvShape, rateLimitSettings } from "@/lib/rate-limit/env";
import { rateLimitEnv } from "@/tests/support/rate-limit-env";
import { z } from "zod";

vi.mock("@/lib/config/config", () => ({
  getConfig: () => ({
    rateLimit: rateLimitSettings(z.object(rateLimitEnvShape).parse({ ...rateLimitEnv, RATE_LIMIT_GAUGE: "2" })),
  }),
}));

const { proxy } = await import("./proxy");

function call(path: string): ReturnType<typeof proxy> {
  return proxy(new NextRequest(`http://localhost:3000${path}`, { headers: { "x-forwarded-for": "203.0.113.7" } }));
}

describe("proxy", () => {
  it("answers the call over the limit with 429, the JSON error and retry-after, and leaves health alone", async () => {
    expect(call("/api/gauge?token=x").status).toBe(200);
    expect(call("/api/%67auge").status).toBe(200);
    const blocked = call("/api/gauge");
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({
      error: "rate_limited",
      message: "Too many requests. Try again in a moment.",
    });
    expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
    for (let n = 0; n < 20; n += 1) expect(call("/api/health").status).toBe(200);
  });
});
