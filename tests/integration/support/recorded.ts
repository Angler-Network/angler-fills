import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { type NewsItem, newsPageSchema } from "@/lib/angler/news/news";
import { ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { envelopeSchema } from "@/lib/provider-read/fixtures";
import { fixtureBodies } from "./fake-upstream";
import { JUP_BACKTEST_POOL } from "./addresses";

/** The pool's minute candles of the recording, oldest first: the data behind every demo-mode backtest. */
export function recordedCandles(poolAddress = JUP_BACKTEST_POOL): { time: number; open: string; close: string }[] {
  const byTime = new Map<number, { open: string; close: string }>();
  for (const body of fixtureBodies(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/minute`)) {
    for (const { time, open, close } of ohlcvSchema.parse(body).candles) byTime.set(time, { open, close });
  }
  return [...byTime].map(([time, prices]) => ({ time, ...prices })).sort((a, b) => a.time - b.time);
}

const ANGLER_DIR = path.join(process.cwd(), "fixtures", "angler");

/**
 * Every recorded Angler item asked for one coin symbol, each id once. The recording holds two sets: the pages of the
 * report's and the replay's window, and the backtest's pages, which Angler filtered by importance (`min_importance`).
 */
export function recordedNews(symbol: string, set: "window" | "backtest" = "window"): NewsItem[] {
  const byId = new Map<number, NewsItem>();
  for (const file of readdirSync(ANGLER_DIR)) {
    const { request, body } = envelopeSchema.parse(JSON.parse(readFileSync(path.join(ANGLER_DIR, file), "utf8")));
    if (request.query?.["coin"] !== symbol) continue;
    if ((request.query?.["min_importance"] !== undefined) !== (set === "backtest")) continue;
    for (const item of newsPageSchema.parse(body).items) byId.set(item.id, item);
  }
  return [...byId.values()];
}
