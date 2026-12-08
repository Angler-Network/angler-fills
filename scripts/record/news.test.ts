import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFixture } from "@/lib/angler/fixtures";
import { newsRequest } from "@/lib/angler/news";
import { manifestSchema } from "@/lib/coingecko/manifest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import { recordNews } from "./news";

vi.mock("./criteria", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./criteria")>()),
  NEWS_REQUEST_INTERVAL_MS: 0,
}));

const now = new Date("2026-12-08T12:00:00.000Z");
const article = {
  id: 1,
  title: "Headline",
  content: "Full article text.",
  importance_score: 50,
  coins: ["JUP"],
  published_at: "2026-12-01T10:00:00Z",
  ingested_at: "2026-12-01T10:00:03Z",
  late: false,
};
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "fills-record-news-"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ items: [article] }), { status: 200 })),
  );
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe("recordNews", () => {
  it("does nothing without an Angler key", async () => {
    const config = parseConfig(reportEnv);
    await expect(recordNews(config, dir, ["JUP"], now)).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("records one page per distinct symbol over the wallet window, without the article text", async () => {
    const config = parseConfig({ ...reportEnv, ANGLER_API_KEY: "fakefakefake" });
    const recorded = await recordNews(config, dir, ["JUP", "BONK", "JUP"], now);

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(recorded).toEqual({
      window: { from: "2026-11-09T12:00:00.000Z", to: "2026-12-08T12:00:00.000Z" },
      coins: ["JUP", "BONK"],
    });
    const request = newsRequest({ coin: "JUP", from: new Date(recorded?.window.from ?? ""), to: now });
    const body = await readFixture(request, dir);
    expect(JSON.stringify(body)).not.toContain("Full article text");
    expect(body).toMatchObject({ items: [{ id: 1, title: "Headline" }] });
  });
});

describe("manifest", () => {
  it("reads a manifest recorded before the news existed, as no news", () => {
    const old = {
      recordedAt: "2026-12-08T12:00:00.000Z",
      network: "solana",
      sources: { spot: "geckoterminal-public", report: null },
      wallet: null,
      tokens: [],
      pools: [],
      swapTxHashes: [],
    };
    expect(manifestSchema.parse(old).news).toBeNull();
  });
});
