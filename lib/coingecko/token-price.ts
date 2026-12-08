import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { decimalString } from "./decimal-string";
import type { CoingeckoRequest } from "./request";

const ADDRESS_SEPARATOR = ",";

/** Addresses are sorted and deduplicated, so the same set of tokens always uses the same fixture. */
export function tokenPriceRequest(network: string, addresses: string[]): CoingeckoRequest {
  const unique = [...new Set(addresses)].sort();
  return { path: `/onchain/simple/networks/${network}/token_price/${unique.join(ADDRESS_SEPARATOR)}` };
}

export const tokenPriceSchema = z
  .object({
    data: z.object({ attributes: z.object({ token_prices: z.record(z.string(), decimalString.nullable()) }) }),
  })
  .transform((body): Record<string, string> => {
    const prices: Record<string, string> = {};
    for (const [address, price] of Object.entries(body.data.attributes.token_prices)) {
      if (price !== null) prices[address] = price;
    }
    return prices;
  });

/** USD price per token address. Addresses Coingecko does not know are missing from the result. */
export function getTokenPrices(addresses: string[], config: AppConfig = getConfig()): Promise<Record<string, string>> {
  return coingeckoGet(tokenPriceRequest(config.coingecko.network, addresses), tokenPriceSchema, config);
}
