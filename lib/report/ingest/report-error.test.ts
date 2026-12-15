import { describe, expect, it } from "vitest";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { apiErrorSchema } from "@/lib/api/errors/error-body";
import { toReportFailure } from "./report-error";

const failure = (kind: ConstructorParameters<typeof CoingeckoError>[0]) =>
  toReportFailure(new CoingeckoError(kind, "/onchain/wallets/SECRETPATH/trades", "detail", 500));

describe("toReportFailure", () => {
  it.each([
    ["fixture", 404, "no_demo_data"],
    ["rate_limit", 429, "rate_limited"],
    ["http", 503, "upstream_failed"],
    ["timeout", 503, "upstream_failed"],
    ["schema", 503, "upstream_failed"],
    ["config", 500, "internal_error"],
  ] as const)("maps a %s error to %i %s without echoing the upstream text", (kind, status, code) => {
    const result = failure(kind);
    expect(result.status).toBe(status);
    expect(apiErrorSchema.parse(result.body).error).toBe(code);
    expect(JSON.stringify(result.body)).not.toContain("SECRETPATH");
  });

  it("hides the text of an unknown error", () => {
    expect(toReportFailure(new Error("rpc url with key")).body.message).not.toContain("key");
  });
});
