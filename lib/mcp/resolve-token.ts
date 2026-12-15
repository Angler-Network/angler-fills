import "server-only";
import { poolRuleOf } from "@/lib/spot/env";
import { isAddress } from "@solana/kit";
import { apiFailure, type ApiFailure } from "@/lib/api/errors/api-error";
import type { AppConfig } from "@/lib/config/config";
import { readSearch } from "@/lib/spot/read";
import { searchTokens } from "@/lib/spot/search-tokens";

export type ResolvedToken = { mint: string; symbol: string | null };

/**
 * A mint address is the token. A symbol is looked up as the spot search does and the best listed token of that exact
 * symbol is used: the search ranks listed tokens first, then the most liquid, so a look-alike never leads. A failed
 * read is thrown for the tool to answer.
 */
export async function resolveToken(input: string, config: AppConfig): Promise<ResolvedToken | ApiFailure> {
  const text = input.trim();
  if (isAddress(text)) return { mint: text, symbol: null };
  const { pools } = await readSearch(text, config);
  const quoteAssets = new Set(config.quoteAssetAddresses);
  const found = searchTokens(pools, text, quoteAssets, poolRuleOf(config.spot)).find(
    (token) => token.symbol.toLowerCase() === text.toLowerCase(),
  );
  if (found === undefined) {
    return apiFailure("invalid_query", `No token with the symbol "${text}" was found. Pass its mint address.`, {
      fields: { token: "no token with this symbol" },
    });
  }
  return { mint: found.address, symbol: found.symbol };
}

export function isFailure(resolved: ResolvedToken | ApiFailure): resolved is ApiFailure {
  return "body" in resolved;
}
