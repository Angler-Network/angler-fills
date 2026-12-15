import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFixture } from "@/lib/angler/fixtures";
import { newsRequest } from "@/lib/angler/news/news";
import { NEWS_MAX_PAGES } from "@/lib/angler/news/news-pages";
import { manifestSchema } from "@/lib/coingecko/recording/manifest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { recordNews } from "./news";

vi.mock("../criteria", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../criteria")>()),
  NEWS_REQUEST_INTERVAL_MS: 0,
}));

const now = new Date("2026-12-08T12:00:00.000Z");
const from = new Date("2026-11-09T12:00:00.000Z");
const config = parseConfig({ ...reportEnv, ANGLER_API_KEY: "fakefakefake" });

function article(id: number, publishedAt: string) {
  return {
    id,
    title: `Headline ${id}`,
    content: "Full article text.",
    importance_score: 50,
    coins: ["JUP"],
    published_at: publishedAt,
    ingested_at: publishedAt,
    late: false,
  };
}

/** Answers by coin and cursor. `SOL` always has a next page; every other coin has one page. */
function answer(url: string): unknown {
  const query = new URL(url).searchParams;
  if (query.get("coin") !== "SOL") return { items: [article(1, "2026-12-01T10:00:00Z")] };
  const page = query.get("cursor") === null ? 1 : Number(query.get("cursor"));
  return { items: [article(100 + page, `2026-12-0${8 - page}T10:00:00Z`)], next_cursor: String(page + 1) };
}

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "fills-record-news-"));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(JSON.stringify(answer(String(url))), { status: 200 })),
  );
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe("recordNews", () => {
  it("does nothing without an Angler key", async () => {
    await expect(recordNews(parseConfig(reportEnv), dir, ["JUP"], now)).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("records one page per distinct symbol, whatever its case, without the article text", async () => {
    const recorded = await recordNews(config, dir, ["JUP", "jup", " Jup "], now);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(recorded?.manifest).toEqual({
      window: { from: from.toISOString(), to: now.toISOString() },
      coins: [{ symbol: "JUP", coveredFrom: from.toISOString(), truncated: false }],
    });
    expect(recorded?.items.get("JUP")?.map((item) => item.id)).toEqual([1]);
    const body = await readFixture(newsRequest({ coin: "JUP", from, to: now }), dir);
    expect(JSON.stringify(body)).not.toContain("Full article text");
    expect(body).toMatchObject({ items: [{ id: 1, title: "Headline 1" }] });
  });

  it("follows the cursor up to the page cap and records the span the pages cover", async () => {
    const recorded = await recordNews(config, dir, ["SOL"], now);

    expect(fetch).toHaveBeenCalledTimes(NEWS_MAX_PAGES);
    expect(recorded?.manifest.coins).toEqual([
      { symbol: "SOL", coveredFrom: `2026-12-0${8 - NEWS_MAX_PAGES}T10:00:00.000Z`, truncated: true },
    ]);
    const second = await readFixture(newsRequest({ coin: "SOL", from, to: now, cursor: "2" }), dir);
    expect(second).toMatchObject({ items: [{ id: 102 }], next_cursor: "3" });
  });

  it("stops on the first failed call, so the run publishes nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 500 })),
    );
    await expect(recordNews(config, dir, ["JUP"], now)).rejects.toMatchObject({ kind: "http" });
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
