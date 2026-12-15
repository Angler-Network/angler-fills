import { describe, expect, it } from "vitest";
import type { NewsCoin, NewsEquity, NewsItem } from "./news";
import { newsForEquity, newsForSymbol, newsForToken } from "./token-match";

function item(id: number, ...coinEntities: NewsCoin[]): NewsItem {
  return {
    id,
    sourceId: undefined,
    // The title names its coins: a backtest counts only a headline that names its token.
    title: `Headline ${id} about ${coinEntities.map((entity) => entity.name).join(", ")}`,
    url: undefined,
    importanceScore: 50,
    coins: coinEntities.map((entity) => entity.symbol),
    coinEntities,
    equityEntities: [],
    summary: undefined,
    publishedAt: "2026-12-01T00:00:00Z",
    ingestedAt: "2026-12-01T00:00:03Z",
    late: false,
  };
}

const coin = (name: string, symbol: string): NewsCoin => ({ name, symbol, canonicalId: symbol, confidence: 0.99 });

describe("newsForToken", () => {
  const jupiter = { symbol: "JUP", name: "Jupiter" };

  it.each([
    ["the coin's name in the title", "Jupiter's Litterbox Trust adds 177.5k JUP", undefined, true],
    ["the ticker in the title", "JUP rallies after the vote", undefined, true],
    ["the name in the summary only", "A DEX launches perps", "Jupiter opens perps on Solana.", true],
    [
      "a list article that tags the coin but names it nowhere",
      "Binance Resumes More Crypto Withdrawals, Including Chainlink and Official Trump",
      undefined,
      false,
    ],
    ["a word that only contains the name", "Jupiterian dreams", undefined, false],
  ])("keeps a headline with %s: %s", (_name, title, summary, kept) => {
    const tagged = { ...item(1, coin("Jupiter", "JUP")), title, summary };
    expect(newsForToken([tagged], jupiter)).toHaveLength(kept ? 1 : 0);
  });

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

describe("newsForEquity", () => {
  const equity = (symbol: string | undefined, confidence = 0.95, canonicalId?: string): NewsEquity => ({
    name: "NVIDIA",
    symbol,
    canonicalId,
    confidence,
  });
  const tagged = (id: number, ...equityEntities: NewsEquity[]): NewsItem => ({
    ...item(id),
    title: "Nvidia unveils a new chip",
    equityEntities,
  });
  const nvidia = { ticker: "NVDA", company: "Nvidia" };

  it.each([
    { name: "keeps an item tagged with the ticker, in any case", items: [tagged(1, equity("nvda"))], kept: [1] },
    {
      name: "keeps an item whose canonical id is the ticker",
      items: [tagged(1, equity(undefined, 0.95, "NVDA"))],
      kept: [1],
    },
    { name: "drops an item tagged with another company", items: [tagged(1, equity("AMD"))], kept: [] },
    { name: "drops an item with no equity tag, whatever its text says", items: [item(1)], kept: [] },
    { name: "drops a tag below the minimum score", items: [tagged(1, equity("NVDA", 0.5))], kept: [] },
    {
      name: "finds the company among the tags of the item",
      items: [tagged(1, equity("AMD"), equity("NVDA"))],
      kept: [1],
    },
  ])("$name", ({ items, kept }) => {
    expect(newsForEquity(items, nvidia, 0.8).map((entry) => entry.id)).toEqual(kept);
  });

  const headline = (title: string, summary?: string, originalTitle?: string): NewsItem => ({
    ...tagged(1, equity("NVDA")),
    title,
    summary,
    originalTitle,
  });

  it.each([
    { title: "Nvidia unveils Rubin chips at its developer conference", kept: true },
    { title: "NVIDIA'S data center sales beat estimates", kept: true },
    { title: "NVDA falls 3% after the export rule", kept: true },
    { title: "Chip stocks slide; $nvda leads the losses", kept: true },
    { title: "Strategy Is Worth $4 Billion Less Than Its Bitcoin", kept: false },
    { title: "Nebius Stock Slides 7%", kept: false },
    { title: "NVDAx volume doubles on Solana", kept: false },
    // A market story that names the company only in its summary is not a headline about it (13 December: "Nasdaq sinks
    // about 4% as AI rout…" was counted for NVDAx).
    {
      title: "Nasdaq sinks about 4% as AI rout spooks Wall St",
      summary: "Nvidia led the losses of the day.",
      kept: false,
    },
    { title: "Les puces reculent", originalTitle: "Nvidia recule de 3 %", kept: true },
  ])(
    "keeps a tagged item only when its headline names the company or the ticker: $title",
    ({ title, kept, ...rest }) => {
      const items = [headline(title, rest.summary, rest.originalTitle)];
      expect(newsForEquity(items, nvidia, 0.8)).toHaveLength(kept ? 1 : 0);
    },
  );
});
