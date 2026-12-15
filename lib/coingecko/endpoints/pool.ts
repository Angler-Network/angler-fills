import { z } from "zod";
import { plainSymbol } from "@/lib/shared/token-symbol";
import { decimalString } from "../decimal-string";

const tokenIncluded = z.object({
  id: z.string(),
  type: z.literal("token"),
  attributes: z.object({
    address: z.string(),
    name: z.string().nullish(),
    symbol: z.string().nullish(),
    decimals: z.number().int().nullish(),
    image_url: z.string().nullish(),
    coingecko_coin_id: z.string().nullish(),
  }),
});

const dexIncluded = z.object({ id: z.string(), type: z.literal("dex"), attributes: z.object({ name: z.string() }) });

const included = z
  .array(z.union([tokenIncluded, dexIncluded, z.object({ id: z.string(), type: z.string() })]))
  .default([]);

const relation = z.object({ data: z.object({ id: z.string() }) });

const poolItem = z.object({
  id: z.string(),
  type: z.literal("pool"),
  attributes: z.object({
    address: z.string(),
    name: z.string(),
    pool_created_at: z.string().nullish(),
    base_token_price_usd: decimalString.nullable(),
    quote_token_price_usd: decimalString.nullable(),
    reserve_in_usd: decimalString.nullable(),
    volume_usd: z.object({ h24: decimalString.nullish() }),
    price_change_percentage: z.object({ h24: decimalString.nullish() }).optional(),
    transactions: z.object({ h24: z.object({ buys: z.number().int(), sells: z.number().int() }) }).optional(),
  }),
  relationships: z.object({ base_token: relation, quote_token: relation, dex: relation.optional() }),
});

/** `symbol` and `name` fall back to the address when Coingecko has none (long-tail tokens). */
export type PoolToken = {
  address: string;
  symbol: string;
  name: string;
  decimals: number | undefined;
  /** Set when Coingecko links the token to a listed coin. Look-alike tokens have none. */
  coingeckoCoinId: string | undefined;
  /** The token's logo: an https link, or none when Coingecko has no image for it. */
  imageUrl?: string | undefined;
};

export type Pool = {
  address: string;
  name: string;
  dex: { id: string; name: string } | undefined;
  baseToken: PoolToken;
  quoteToken: PoolToken;
  baseTokenPriceUsd: string | null;
  quoteTokenPriceUsd: string | null;
  /** Current liquidity. Coingecko gives no history, so it is not the liquidity at a past swap. */
  reserveInUsd: string | null;
  volumeH24Usd: string | null;
  /** Percent change over 24 hours of the pool's base token price, as Coingecko gives it ("0.2" is 0.2%). Null when it sends none. */
  priceChangeH24Percent?: string | null | undefined;
  /** Buys and sells of the last 24 hours: how often the pool trades. Null when Coingecko sends none. */
  transactionsH24: number | null;
  createdAt: string | null;
};

type PoolItem = z.infer<typeof poolItem>;
type Included = z.infer<typeof included>;

/** Coingecko sends a placeholder (`missing.png`) for a token with no image, and the link comes from a third party: only https is kept. */
function logoUrl(url: string | null | undefined): string | undefined {
  if (url == null || !url.startsWith("https://")) return undefined;
  return /\/missing[^/]*$/.test(url.split("?")[0] ?? "") ? undefined : url;
}

function resolveToken(id: string, items: Included, ctx: z.RefinementCtx): PoolToken {
  const found = items.find((item) => item.id === id && item.type === "token");
  const parsed = tokenIncluded.safeParse(found);
  if (!parsed.success) {
    ctx.addIssue({ code: "custom", message: `token ${id} is not in "included"` });
    return { address: id, symbol: "", name: "", decimals: undefined, coingeckoCoinId: undefined, imageUrl: undefined };
  }
  const { address, symbol, name, decimals, coingecko_coin_id, image_url } = parsed.data.attributes;
  return {
    address,
    symbol: symbol == null ? address : plainSymbol(symbol),
    name: name ?? address,
    decimals: decimals ?? undefined,
    coingeckoCoinId: coingecko_coin_id ?? undefined,
    imageUrl: logoUrl(image_url),
  };
}

function toPool(item: PoolItem, items: Included, ctx: z.RefinementCtx): Pool {
  const a = item.attributes;
  const dexId = item.relationships.dex?.data.id;
  const dexItem = items.find((entry) => entry.id === dexId && entry.type === "dex");
  const dex =
    dexId === undefined
      ? undefined
      : { id: dexId, name: dexIncluded.safeParse(dexItem).data?.attributes.name ?? dexId };
  return {
    address: a.address,
    name: a.name,
    dex,
    baseToken: resolveToken(item.relationships.base_token.data.id, items, ctx),
    quoteToken: resolveToken(item.relationships.quote_token.data.id, items, ctx),
    baseTokenPriceUsd: a.base_token_price_usd,
    quoteTokenPriceUsd: a.quote_token_price_usd,
    reserveInUsd: a.reserve_in_usd,
    volumeH24Usd: a.volume_usd.h24 ?? null,
    priceChangeH24Percent: a.price_change_percentage?.h24 ?? null,
    transactionsH24: a.transactions === undefined ? null : a.transactions.h24.buys + a.transactions.h24.sells,
    createdAt: a.pool_created_at ?? null,
  };
}

/** Pool list endpoints (search, network, token): data is an array and tokens come in "included". */
export const poolListSchema = z
  .object({ data: z.array(poolItem), included })
  .transform((body, ctx): Pool[] => body.data.map((item) => toPool(item, body.included, ctx)));

/** Pool details endpoint: data is one pool. */
export const poolSchema = z
  .object({ data: poolItem, included })
  .transform((body, ctx): Pool => toPool(body.data, body.included, ctx));

/** Every pool request asks for the same includes, so a pool always arrives with its tokens and dex. */
export const POOL_INCLUDE = "base_token,quote_token,dex";
