import { describe, expect, it } from "vitest";
import { GET as backtest } from "@/app/api/headline/backtest/route";
import { GET as newsProfile } from "@/app/api/headline/news-profile/route";
import { GET as report } from "@/app/api/report/[wallet]/route";
import { GET as quote } from "@/app/api/swap/quote/route";
import { REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { API_ERRORS } from "./errors/error-codes";
import { apiErrorSchema } from "./errors/error-body";

const request = (path: string) => new Request(`http://localhost${path}`);
const reportContext = (wallet: string) => ({ params: Promise.resolve({ wallet }) });
const RULE = `token=${REPORT_USDC}&minImportance=60&sizeUsd=1000&holdingMinutes=60&maxCostBps=50`;

describe("the error envelope of the read routes", () => {
  it.each([
    [
      "backtest without a token",
      () => backtest(request("/api/headline/backtest")),
      "invalid_query",
      ["token", "minImportance", "sizeUsd", "holdingMinutes", "maxCostBps"],
    ],
    [
      "backtest with an importance above 100",
      () => backtest(request(`/api/headline/backtest?${RULE.replace("minImportance=60", "minImportance=500")}`)),
      "invalid_query",
      { minImportance: "must be at most 100" },
    ],
    [
      "backtest with a size that is not a number",
      () => backtest(request(`/api/headline/backtest?${RULE.replace("sizeUsd=1000", "sizeUsd=lots")}`)),
      "invalid_query",
      { sizeUsd: "must be a decimal above 0" },
    ],
    [
      "news profile without a token",
      () => newsProfile(request("/api/headline/news-profile")),
      "invalid_query",
      { token: "required" },
    ],
    [
      "news profile with a token that is not an address",
      () => newsProfile(request("/api/headline/news-profile?token=nope")),
      "invalid_query",
      { token: "must be a Solana address" },
    ],
    [
      "report for a wallet that is not an address",
      () => report(request("/api/report/notawallet"), reportContext("notawallet")),
      "invalid_wallet",
      { wallet: "must be a base58 Solana address" },
    ],
    [
      "quote without an amount",
      () => quote(request(`/api/swap/quote?inputMint=${REPORT_SOL}&outputMint=${REPORT_USDC}`)),
      "invalid_query",
      ["amount"],
    ],
  ])("answers %s as {error, message, fields} with the status of its code", async (_name, call, code, fields) => {
    const response = await call();
    const body = apiErrorSchema.parse(await response.json());
    expect(body.error).toBe(code);
    expect(response.status).toBe(API_ERRORS[code as keyof typeof API_ERRORS].status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.message).toMatch(/^[A-Z].*\.$/);
    if (Array.isArray(fields)) expect(Object.keys(body.fields ?? {})).toEqual(expect.arrayContaining(fields));
    else expect(body.fields).toMatchObject(fields);
  });
});
