import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { stockNotice } from "./stock-notice";

function response(stock: BacktestResponse["token"]["stock"], trades: number, noPrice: number, blocked: number) {
  return {
    token: { stock },
    result: { trades: new Array(trades).fill(null), totals: { noPrice, blockedByCost: blocked }, maxGapMinutes: 15 },
  } as unknown as Pick<BacktestResponse, "token" | "result">;
}

describe("stockNotice", () => {
  it("is for a tokenized stock only", () => {
    expect(stockNotice(response(null, 10, 1, 1))).toBeNull();
  });

  it("labels the result Experimental and counts the headlines with no price and the trades the guard blocked", () => {
    const notice = stockNotice(response({ ticker: "NVDA", company: "Nvidia" }, 40, 10, 24));
    expect(notice?.label).toBe("Experimental");
    expect(notice?.lines).toEqual([
      expect.stringContaining("equity tag NVDA of Nvidia"),
      expect.stringMatching(/^10 of the 40 headlines the rule ran on \(25%\) had no price.*within 15 minutes/),
      expect.stringMatching(/^24 of them \(60%\) were blocked by the cost limit/),
    ]);
  });

  it("states no share when the rule ran on no headline", () => {
    expect(stockNotice(response({ ticker: "NVDA", company: "Nvidia" }, 0, 0, 0))?.lines).toHaveLength(1);
  });
});
