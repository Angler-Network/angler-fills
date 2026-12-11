import { describe, expect, it, vi } from "vitest";
import type { Ohlcv } from "@/lib/coingecko/ohlcv";
import { collectCandlePages } from "./candle-pages";

function page(...times: number[]): Ohlcv {
  return { candles: times.map((time) => ({ time, open: "1", high: "1", low: "1", close: "1", volume: "1" })) };
}

describe("collectCandlePages", () => {
  it("starts each page at the oldest candle of the one before and orders the result oldest first", async () => {
    const loadPage = vi.fn(async (before: number) => (before === 1000 ? page(700, 800, 900) : page(400, 500, 700)));
    const span = await collectCandlePages(1000, 100, 2, loadPage);
    expect(loadPage.mock.calls.map(([before]) => before)).toEqual([1000, 700]);
    expect(span.candles.map((candle) => candle.timestamp)).toEqual([400, 500, 700, 800, 900]);
    expect(span.coveredFrom).toBe(400);
    expect(span).toMatchObject({ cut: true, stoppedBy: "page_limit" });
  });

  it("stops at the start of the window and says nothing is cut", async () => {
    const loadPage = vi.fn(async () => page(90, 500));
    const span = await collectCandlePages(1000, 100, 5, loadPage);
    expect(loadPage).toHaveBeenCalledTimes(1);
    expect(span).toMatchObject({ cut: false, stoppedBy: "window_start" });
  });

  it("stops at an empty page or a page that goes no further back, and says it is cut", async () => {
    expect(await collectCandlePages(1000, 100, 5, async () => null)).toMatchObject({
      cut: true,
      stoppedBy: "history_start",
    });
    const stuck = vi.fn(async () => page(1000));
    const span = await collectCandlePages(1000, 100, 5, stuck);
    expect(stuck).toHaveBeenCalledTimes(1);
    expect(span).toMatchObject({ coveredFrom: 1000, cut: true, stoppedBy: "history_start" });
  });
});
