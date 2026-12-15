import { shortAddress } from "@/lib/solana/tokens";

/**
 * The symbol Coingecko gives the token with its shortened mint, so a look-alike with the same symbol is told apart even
 * where there is no tooltip (a touch screen). Without a symbol, the shortened mint alone.
 */
export function tokenLabel(address: string, symbols: Readonly<Record<string, string>>): string {
  const symbol = symbols[address];
  return symbol === undefined ? shortAddress(address) : `${symbol} ${shortAddress(address)}`;
}
