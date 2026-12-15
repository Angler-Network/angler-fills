/** Coingecko writes some symbols with a leading "$" ("$WIF"); the news API and the page know the token as "WIF". */
export function plainSymbol(symbol: string): string {
  return symbol.trim().replace(/^\$+/, "");
}
