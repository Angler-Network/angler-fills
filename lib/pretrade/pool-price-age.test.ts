import { describe, expect, it } from "vitest";
import { poolPriceAgeText } from "./pool-price-age";

const READ_AT = "2026-12-08T22:49:36.000Z";
const CANDLE_22_43 = Date.parse("2026-12-08T22:43:00.000Z") / 1000;
const pool = (newestCandleTime: number | null) => ({ address: "p", name: "JUP / SOL", dex: "Orca", newestCandleTime });

describe("poolPriceAgeText", () => {
  it.each([
    ["minutes", CANDLE_22_43, "newest 1m candle 8 Dec 2026, 22:43 UTC, 6 min before the read"],
    ["hours and minutes", CANDLE_22_43 - 120 * 60, "newest 1m candle 8 Dec 2026, 20:43 UTC, 2 h 6 min before the read"],
    ["days and hours", CANDLE_22_43 - 27 * 3600, "newest 1m candle 7 Dec 2026, 19:43 UTC, 1 d 3 h before the read"],
    ["a candle after the read", CANDLE_22_43 + 3600, "newest 1m candle 8 Dec 2026, 23:43 UTC, 0 min before the read"],
  ])("counts %s from the candle to the read", (_name, time, text) => {
    expect(poolPriceAgeText(pool(time), READ_AT)).toBe(text);
  });

  it("says the age is unknown when the candles were not read", () => {
    expect(poolPriceAgeText(pool(null), READ_AT)).toContain("age unknown");
  });
});
