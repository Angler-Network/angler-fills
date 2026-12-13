import { type NewsCoin, type NewsEquity, type NewsItem, normalizeSymbol } from "./news";

export type TokenRef = { symbol: string; name: string };

function plain(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Angler scores each coin entity of an item (0 to 1). A plain name or ticker hit gets the flat 0.9 of its registry. */
function scored(entity: NewsCoin, minConfidence: number): boolean {
  return entity.confidence >= minConfidence;
}

/**
 * Angler's `coin` filter takes a symbol, and its registry has one entry per symbol: the canonical id of a coin is its
 * symbol (`JUP`). A long-tail token that shares its ticker with another coin therefore gets that coin's headlines too.
 * This keeps the items whose coin entity has the token's symbol and the token's name, as Coingecko names it (letters and
 * digits only, any case). An item with no such entity is dropped: for a backtest a missed headline is safer than a wrong one.
 * `minConfidence` also drops an item whose entity Angler scored below it: the entity carries no Coingecko id (its
 * `canonical_id` is the ticker), so the score is the strongest sign that the item is about the coin and not a namesake.
 * The title or the summary must also name the coin or its ticker as a word: Angler tags every coin of a list article
 * ("Binance resumes withdrawals of 11 tokens"), and a backtest of JUP news must not count a story about others.
 */
export function newsForToken(items: NewsItem[], token: TokenRef, minConfidence = 0): NewsItem[] {
  const symbol = normalizeSymbol(token.symbol);
  const name = plain(token.name);
  const pattern = wordPattern([token.name, symbol]);
  return items.filter(
    (item) =>
      item.coinEntities.some(
        (entity) => entity.symbol === symbol && plain(entity.name) === name && scored(entity, minConfidence),
      ) && namesInText(item, pattern),
  );
}

/**
 * For the network's native mint (`SOL_MINT`): Coingecko links it to the coin "Wrapped SOL" and Angler's coin is "Solana",
 * so the name check would drop every item. The symbol alone is enough here: the native token is the only token of its
 * network with this ticker that matters, and the caller picks this match from the mint, not from a list.
 */
export function newsForSymbol(items: NewsItem[], symbol: string, minConfidence = 0): NewsItem[] {
  const wanted = normalizeSymbol(symbol);
  return items.filter((item) =>
    item.coinEntities.some((entity) => entity.symbol === wanted && scored(entity, minConfidence)),
  );
}

function scoredEquity(entity: NewsEquity, minConfidence: number): boolean {
  return entity.confidence >= minConfidence;
}

function isTicker(entity: NewsEquity, ticker: string): boolean {
  return [entity.symbol, entity.canonicalId].some((id) => id !== undefined && normalizeSymbol(id) === ticker);
}

export type StockRef = { ticker: string; company: string };

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A name of several words matches with any punctuation between them: "the jupiter token" names "The Jupiter-Token". */
function namePattern(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");
  return words.map(escapeRegExp).join("[^\\p{L}\\p{N}]*");
}

/** `word` as a whole word, any case: "Nvidia's" names Nvidia, "Coinbase" does not name COIN. */
function wordPattern(words: readonly string[]): RegExp {
  const alternatives = words
    .map(namePattern)
    .filter((pattern) => pattern !== "")
    .join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "iu");
}

function namesInText(item: NewsItem, pattern: RegExp): boolean {
  return [item.title, item.originalTitle, item.summary].some((text) => text !== undefined && pattern.test(text));
}

/** The headline itself, in English or as published, names it: a summary mention is not enough for a company. */
function namesInTitle(item: NewsItem, pattern: RegExp): boolean {
  return [item.title, item.originalTitle].some((text) => text !== undefined && pattern.test(text));
}

/**
 * The items about a listed company, for a tokenized stock: an `equity` entity whose symbol (or canonical id) is the
 * ticker, scored at `minConfidence` or more, and a headline that names the company or the ticker as a word. Angler tags
 * the equity of a company that a market story only mentions in passing ("Nasdaq sinks 4%…" with Nvidia in its summary),
 * so neither the tag nor a summary mention is enough; a text hit alone never counts either. A missed headline is safer
 * than a wrong one.
 */
export function newsForEquity(items: NewsItem[], stock: StockRef, minConfidence = 0): NewsItem[] {
  const wanted = normalizeSymbol(stock.ticker);
  const pattern = wordPattern([stock.company, stock.ticker]);
  return items.filter(
    (item) =>
      item.equityEntities.some((entity) => isTicker(entity, wanted) && scoredEquity(entity, minConfidence)) &&
      namesInTitle(item, pattern),
  );
}
