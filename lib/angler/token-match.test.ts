import { describe, expect, it } from "vitest";
import type { NewsCoin, NewsItem } from "./news";
import { newsForSymbol, newsForToken } from "./token-match";

function item(id: number, ...coinEntities: NewsCoin[]): NewsItem {
  return {
    id,
    sourceId: undefined,
    title: `Headline ${id}`,
    url: undefined,
    importanceScore: 50,
    coins: coinEntities.map((entity) => entity.symbol),
    coinEntities,
    summary: undefined,
    publishedAt: "2026-12-01T00:00:00Z",
    ingestedAt: "2026-12-01T00:00:03Z",
    late: false,
  };
}

const coin = (name: string, symbol: string): NewsCoin => ({ name, symbol, canonicalId: symbol, confidence: 0.99 });

describe("newsForToken", () => {
  const jupiter = { symbol: "JUP", name: "Jupiter" };

  it("keeps the items about the token and drops those about another coin with the same ticker", () => {
    const items = [item(1, coin("Jupiter", "JUP")), item(2, coin("Justice Unity Protocol", "JUP"))];
    expect(newsForToken(items, jupiter).map((entry) => entry.id)).toEqual([1]);
  });

  it("ignores case and punctuation in the symbol and the name", () => {
    const items = [item(1, coin("The Jupiter-Token", "JUP"))];
    expect(newsForToken(items, { symbol: " Jup ", name: "the jupiter token" })).toHaveLength(1);
  });

  it("matches the entity of the token, not another coin of the same item", () => {
    const items = [item(1, coin("Solana", "SOL"), coin("Jupiter", "JUP"))];
    expect(newsForToken(items, { symbol: "SOL", name: "Jupiter" })).toHaveLength(0);
    expect(newsForToken(items, jupiter)).toHaveLength(1);
  });

  it("drops an item with no coin entity, because it cannot be told from a same-ticker coin", () => {
    expect(newsForToken([item(1)], jupiter)).toEqual([]);
  });

  it.each([
    { name: "keeps a score at the minimum", confidence: 0.91, kept: true },
    { name: "keeps a score above it", confidence: 0.948, kept: true },
    {
      name: "drops Angler's flat score of a plain name hit (a railway stock, a horoscope)",
      confidence: 0.9,
      kept: false,
    },
  ])("with a minimum score of 0.91, $name", ({ confidence, kept }) => {
    const items = [item(1, { ...coin("Jupiter", "JUP"), confidence })];
    expect(newsForToken(items, jupiter, 0.91)).toHaveLength(kept ? 1 : 0);
    expect(newsForToken(items, jupiter)).toHaveLength(1);
  });
});

describe("newsForSymbol", () => {
  it("matches on the symbol alone, so the native token's items survive a name Coingecko and Angler spell differently", () => {
    const items = [item(1, coin("Solana", "SOL")), item(2, coin("Solana Name Service", "SNS")), item(3)];
    expect(newsForToken(items, { symbol: "SOL", name: "Wrapped SOL" })).toEqual([]);
    expect(newsForSymbol(items, "sol").map((entry) => entry.id)).toEqual([1]);
  });

  it("applies the minimum score too", () => {
    const items = [item(1, { ...coin("Solana", "SOL"), confidence: 0.9 })];
    expect(newsForSymbol(items, "SOL", 0.91)).toEqual([]);
  });
});
