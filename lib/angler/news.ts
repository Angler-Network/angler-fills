import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config";
import { anglerGet } from "./client";
import { AnglerError } from "./errors";
import type { AnglerRequest } from "./request";

const NEWS_ENDPOINT = "/v1/news";
/** Documented range 1 to 200, default 50: https://api.angler.network/docs */
export const NEWS_MAX_LIMIT = 200;

export type NewsArgs = {
  /** A coin symbol such as `BONK`, or a canonical id. One coin per call. */
  coin: string;
  /** Inclusive lower bound on `published_at`. */
  from: Date;
  to: Date;
  limit?: number;
};

/** `from`, `to` and `limit` are always sent, so the recorder and a demo-mode read build the same request. */
export function newsRequest(args: NewsArgs): AnglerRequest {
  const coin = args.coin.trim();
  if (coin === "") throw new AnglerError("input", NEWS_ENDPOINT, "a coin is empty");
  if (Number.isNaN(args.from.getTime()) || Number.isNaN(args.to.getTime())) {
    throw new AnglerError("input", NEWS_ENDPOINT, "a time is not a valid date");
  }
  const limit = args.limit ?? NEWS_MAX_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > NEWS_MAX_LIMIT) {
    throw new AnglerError("input", NEWS_ENDPOINT, `limit is not an integer from 1 to ${NEWS_MAX_LIMIT}`);
  }
  return {
    path: NEWS_ENDPOINT,
    query: { coin, from: args.from.toISOString(), to: args.to.toISOString(), limit },
  };
}

const timestamp = z.iso.datetime({ offset: true });

export type NewsItem = {
  id: number;
  sourceId: number | undefined;
  title: string;
  /** Link to the original article, only when it is an http(s) URL. */
  url: string | undefined;
  /** 0 to 100, set by Angler. */
  importanceScore: number;
  /** Uppercase symbols of the coins the item mentions. Empty when Angler lists none. */
  coins: string[];
  summary: string | undefined;
  publishedAt: string;
  /** When Angler read the item. Later than `publishedAt` by seconds, and by hours for a `late` item. */
  ingestedAt: string;
  /** Angler read the item long after its publisher posted it. A late item never reached Angler's live channels. */
  late: boolean;
};

const newsItemWireSchema = z.object({
  id: z.number().int(),
  source_id: z.number().int().optional(),
  title: z.string(),
  // A malformed link drops the link of that item, not the page.
  url: z
    .url({ protocol: /^https?$/ })
    .optional()
    .catch(undefined),
  importance_score: z.number().int().min(0).max(100),
  coins: z.array(z.string()).optional(),
  summary_short: z.string().optional(),
  published_at: timestamp,
  ingested_at: timestamp,
  late: z.boolean(),
});

/**
 * `GET /v1/news` as Angler sends it, cut to the fields we read. The recorder stores a page in this shape, so the article
 * text (`content`, `translations`) never lands in the repository. `next_cursor` is absent on the last page.
 */
export const newsPageWireSchema = z.object({
  items: z.array(newsItemWireSchema),
  next_cursor: z.string().nullish(),
});

export type NewsPage = { items: NewsItem[]; nextCursor: string | null };

export const newsPageSchema = newsPageWireSchema.transform((page): NewsPage => ({
  items: page.items.map((item): NewsItem => ({
    id: item.id,
    sourceId: item.source_id,
    title: item.title,
    url: item.url,
    importanceScore: item.importance_score,
    coins: item.coins ?? [],
    summary: item.summary_short,
    publishedAt: item.published_at,
    ingestedAt: item.ingested_at,
    late: item.late,
  })),
  nextCursor: page.next_cursor ?? null,
}));

/** One page of the newest items that mention the coin in the window. An empty page is a valid answer. */
export function getNews(args: NewsArgs, config: AppConfig = getConfig()): Promise<NewsPage> {
  return anglerGet(newsRequest(args), newsPageSchema, config);
}
