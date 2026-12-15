import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";

/** Angler's text search needs at least this many characters (a shorter `q` answers 400). */
const MIN_COMPANY_CHARS = 3;
const MAX_TOKENIZED_STOCKS = 20;

/** A tokenized stock (an xStocks-style Token-2022 mint) and the listed company it tracks, as configuration states it. */
export type TokenizedStock = {
  mint: string;
  /** The stock's exchange ticker, such as `NVDA`: what Angler's `equity` entity carries as its symbol. */
  ticker: string;
  /** The company's name: the text Angler is searched for. */
  company: string;
};

const tickerSchema = z.string().regex(/^[A-Z][A-Z0-9.]{0,9}$/, "an uppercase ticker");

const entrySchema = z
  .string()
  .transform((entry) => entry.split(":").map((part) => part.trim()))
  .pipe(
    z
      .tuple([solanaAddress, tickerSchema, z.string().min(MIN_COMPANY_CHARS)])
      .transform(([mint, ticker, company]): TokenizedStock => ({ mint, ticker, company })),
  );

/**
 * `TOKENIZED_STOCKS`: comma separated `mint:TICKER:Company name` entries, empty for none. Coingecko names such a token
 * ("NVIDIA xStock", coin id `nvidia-xstock`) but carries no field for the underlying company or its ticker, so the map is configuration.
 */
export const tokenizedStocksSchema = z
  .string()
  .transform((text) => text.split(",").filter((entry) => entry.trim() !== ""))
  .pipe(z.array(entrySchema).max(MAX_TOKENIZED_STOCKS))
  .refine((stocks) => new Set(stocks.map((stock) => stock.mint)).size === stocks.length, "a mint listed twice");

export function stockOfMint(stocks: readonly TokenizedStock[], mint: string): TokenizedStock | undefined {
  return stocks.find((stock) => stock.mint === mint);
}
