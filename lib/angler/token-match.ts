import { type NewsCoin, type NewsItem, normalizeSymbol } from "./news";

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
 */
export function newsForToken(items: NewsItem[], token: TokenRef, minConfidence = 0): NewsItem[] {
  const symbol = normalizeSymbol(token.symbol);
  const name = plain(token.name);
  return items.filter((item) =>
    item.coinEntities.some(
      (entity) => entity.symbol === symbol && plain(entity.name) === name && scored(entity, minConfidence),
    ),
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
