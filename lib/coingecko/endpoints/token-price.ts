import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { coingeckoGet } from "../client";
import { decimalString } from "../decimal-string";
import { CoingeckoError } from "../errors";
import { addressSegment, networkSegment } from "../path";
import type { CoingeckoRequest } from "../request";

const ADDRESS_SEPARATOR = ",";
const TOKEN_PRICE_ENDPOINT = "/onchain/simple/networks/{network}/token_price/{addresses}";
/** Documented limit of one call (Analyst plan or above): https://docs.coingecko.com/reference/onchain-simple-price */
const TOKEN_PRICE_MAX_ADDRESSES = 100;

/** One call. Addresses are sorted and deduplicated, so the same set of tokens always uses the same fixture. */
export function tokenPriceRequest(network: string, addresses: string[]): CoingeckoRequest {
  const unique = [...new Set(addresses)].sort();
  if (unique.length > TOKEN_PRICE_MAX_ADDRESSES) {
    throw new CoingeckoError(
      "input",
      TOKEN_PRICE_ENDPOINT,
      `more than ${TOKEN_PRICE_MAX_ADDRESSES} addresses in one call`,
    );
  }
  const segments = unique.map((address) => addressSegment(address, TOKEN_PRICE_ENDPOINT));
  return {
    path: `/onchain/simple/networks/${networkSegment(network)}/token_price/${segments.join(ADDRESS_SEPARATOR)}`,
  };
}

/** Any number of addresses, split into calls of at most TOKEN_PRICE_MAX_ADDRESSES. */
export function tokenPriceRequests(network: string, addresses: string[]): CoingeckoRequest[] {
  const unique = [...new Set(addresses)].sort();
  const calls: CoingeckoRequest[] = [];
  for (let start = 0; start < unique.length; start += TOKEN_PRICE_MAX_ADDRESSES) {
    calls.push(tokenPriceRequest(network, unique.slice(start, start + TOKEN_PRICE_MAX_ADDRESSES)));
  }
  return calls;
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
export async function getTokenPrices(
  addresses: string[],
  config: AppConfig = getConfig(),
): Promise<Record<string, string>> {
  const calls = tokenPriceRequests(config.coingecko.network, addresses);
  const answers = await Promise.all(calls.map((request) => coingeckoGet(request, tokenPriceSchema, config)));
  return Object.assign({}, ...answers) as Record<string, string>;
}
