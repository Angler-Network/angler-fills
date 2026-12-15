import { describe, expect, it, vi } from "vitest";
import type { NewsItem, NewsPage } from "./news";
import { AnglerError } from "../errors";
import { collectNews } from "./news-window";

const from = new Date("2026-11-09T00:00:00.000Z");
const to = new Date("2026-12-08T00:00:00.000Z");

function item(id: number, publishedAt: string): NewsItem {
  return {
    id,
    sourceId: undefined,
    title: `Headline ${id}`,
    url: undefined,
    importanceScore: 50,
    coins: [],
    coinEntities: [],
    equityEntities: [],
    summary: undefined,
    publishedAt,
    ingestedAt: publishedAt,
    late: false,
  };
}

const first: NewsPage = { items: [item(3, "2026-12-07T00:00:00Z"), item(2, "2026-12-05T00:00:00Z")], nextCursor: "c1" };
const second: NewsPage = { items: [item(1, "2026-11-20T00:00:00Z")], nextCursor: "c2" };
const last: NewsPage = { items: [item(0, "2026-11-10T00:00:00Z")], nextCursor: null };

function pages(...list: NewsPage[]) {
  const queue = [...list];
  return vi.fn(async (_cursor: string | undefined) => queue.shift() ?? { items: [], nextCursor: null });
}

describe("collectNews", () => {
  it("covers the whole window when the last page is reached", async () => {
    const load = pages(first, last);
    const result = await collectNews({ coin: "SOL", from, to }, 3, load);
    expect(result).toMatchObject({ coveredFrom: "2026-11-09T00:00:00.000Z", truncated: false });
    expect(result.items.map((entry) => entry.id)).toEqual([3, 2, 0]);
    expect(load.mock.calls.map(([cursor]) => cursor)).toEqual([undefined, "c1"]);
  });

  it("stops at the page cap and says the news is covered only back to its oldest item", async () => {
    const load = pages(first, second, last);
    const result = await collectNews({ coin: "SOL", from, to }, 2, load);
    expect(load).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ coveredFrom: "2026-11-20T00:00:00.000Z", truncated: true });
    expect(result.items.map((entry) => entry.id)).toEqual([3, 2, 1]);
  });

  it("is complete, not cut, when the cap is the last page", async () => {
    const result = await collectNews({ coin: "SOL", from, to }, 1, pages(last));
    expect(result.truncated).toBe(false);
  });

  it.each([
    ["asks a page that timed out once more, and keeps the pages before it", 1, [3, 2, 0]],
    ["fails when the same page times out twice", 2, null],
  ])("%s", async (_name, timeouts, ids) => {
    let failures = timeouts;
    const load = vi.fn(async (cursor: string | undefined) => {
      if (cursor === "c1" && failures > 0) {
        failures -= 1;
        throw new AnglerError("timeout", "/v1/news", "slow");
      }
      return cursor === undefined ? first : last;
    });
    const read = collectNews({ coin: "SOL", from, to }, 3, load);
    if (ids === null) await expect(read).rejects.toThrow(AnglerError);
    else expect((await read).items.map((entry) => entry.id)).toEqual(ids);
    expect(load.mock.calls.filter(([cursor]) => cursor === undefined)).toHaveLength(1);
  });
});
