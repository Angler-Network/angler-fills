import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { plainSymbol } from "@/lib/shared/token-symbol";
import { anglerGet } from "../client";
import { AnglerError } from "../errors";
import type { AnglerRequest } from "../request";

const NEWS_ENDPOINT = "/v1/news";
/** Documented range 1 to 200, default 50: https://api.angler.network/docs */
export const NEWS_MAX_LIMIT = 200;

const MIN_TEXT_CHARS = 3;

/** One of `coin` and `text` names what the news is about. */
export type NewsArgs = {
  /** A coin symbol such as `BONK`, in any case: Angler documents symbols in uppercase, so the request holds it uppercase. One coin per call. */
  coin?: string | undefined;
  /** Angler's text search over titles and bodies (`q`), for news that has no coin: a company name. At least 3 characters. */
  text?: string | undefined;
  /** Inclusive lower bound on `published_at`. */
  from: Date;
  to: Date;
  limit?: number;
  /** Whole number 0 to 100. Angler then returns only items scored at or above it; left out, the request has no filter. */
  minImportance?: number;
  /** The `nextCursor` of the previous page. */
  cursor?: string;
};

export function normalizeSymbol(symbol: string): string {
  return plainSymbol(symbol).toUpperCase();
}

/** `from`, `to` and `limit` are always sent, so the recorder and a demo-mode read build the same request. */
export function newsRequest(args: NewsArgs): AnglerRequest {
  const coin = args.coin === undefined ? undefined : normalizeSymbol(args.coin);
  const text = args.text?.trim();
  if ((coin === undefined) === (text === undefined)) {
    throw new AnglerError("input", NEWS_ENDPOINT, "exactly one of a coin and a text is needed");
  }
  if (coin === "") throw new AnglerError("input", NEWS_ENDPOINT, "a coin is empty");
  if (text !== undefined && text.length < MIN_TEXT_CHARS) {
    throw new AnglerError("input", NEWS_ENDPOINT, `a text is under ${MIN_TEXT_CHARS} characters`);
  }
  if (Number.isNaN(args.from.getTime()) || Number.isNaN(args.to.getTime())) {
    throw new AnglerError("input", NEWS_ENDPOINT, "a time is not a valid date");
  }
  const limit = args.limit ?? NEWS_MAX_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > NEWS_MAX_LIMIT) {
    throw new AnglerError("input", NEWS_ENDPOINT, `limit is not an integer from 1 to ${NEWS_MAX_LIMIT}`);
  }
  const { minImportance } = args;
  if (minImportance !== undefined && (!Number.isInteger(minImportance) || minImportance < 0 || minImportance > 100)) {
    throw new AnglerError("input", NEWS_ENDPOINT, "minImportance is not an integer from 0 to 100");
  }
  return {
    path: NEWS_ENDPOINT,
    query: {
      coin,
      q: text,
      from: args.from.toISOString(),
      to: args.to.toISOString(),
      limit,
      min_importance: minImportance,
      cursor: args.cursor,
    },
  };
}

const timestamp = z.iso.datetime({ offset: true });

export type NewsCoin = { name: string; symbol: string; canonicalId: string | undefined; confidence: number };

/** An `equity` entity: a listed company. Its `symbol` is the exchange ticker. */
export type NewsEquity = {
  name: string;
  symbol: string | undefined;
  canonicalId: string | undefined;
  confidence: number;
};

export type NewsItem = {
  id: number;
  sourceId: number | undefined;
  /** English: Angler's translation of the title, else its English summary, else the title as the publisher wrote it. */
  title: string;
  /** The publisher's title, set only when `title` is a translation or a summary of it. */
  originalTitle?: string | undefined;
  /** The language code of `originalTitle` as Angler read it. Absent in a recording made before Angler's `lang` was kept. */
  language?: string | undefined;
  /** Link to the original article, only when it is an http(s) URL. */
  url: string | undefined;
  /** 0 to 100, set by Angler. */
  importanceScore: number;
  /** Uppercase symbols of the coins the item mentions. Empty when Angler lists none. */
  coins: string[];
  /** The coin entities of the item: name and symbol as Angler read them. Used by `newsForToken`. */
  coinEntities: NewsCoin[];
  /** The equity entities of the item. Empty when Angler tags none, and when the API key's plan hides equity entities. */
  equityEntities: NewsEquity[];
  summary: string | undefined;
  publishedAt: string;
  /** When Angler read the item. Later than `publishedAt` by seconds, and by hours for a `late` item. */
  ingestedAt: string;
  /** Angler read the item long after its publisher posted it. A late item never reached Angler's live channels. */
  late: boolean;
};

const entityWireSchema = z.object({
  type: z.string(),
  name: z.string(),
  symbol: z.string().optional(),
  canonical_id: z.string().optional(),
  confidence: z.number(),
});

const ENGLISH = "en";

/** A recording made before `lang` was kept has none: a title that is mostly not Latin script is taken as not English. */
function looksEnglish(title: string): boolean {
  const letters = title.match(/\p{L}/gu) ?? [];
  const latin = title.match(/\p{Script=Latin}/gu) ?? [];
  return letters.length === 0 || latin.length * 2 >= letters.length;
}

type TitleFields = Pick<NewsItem, "title" | "originalTitle" | "language">;

/**
 * The title to show, in English: Angler's translation, else its English summary, else the title as written. The
 * original goes along when the shown title is not it, so the page can tag the language and show the original on hover.
 */
function englishTitle(item: {
  title: string;
  lang?: string | undefined;
  translations?: { en?: { title?: string | undefined } | undefined } | undefined;
  summary_short?: string | undefined;
}): TitleFields {
  const english =
    item.lang === undefined ? looksEnglish(item.title) : item.lang.toLowerCase().split("-")[0] === ENGLISH;
  if (english) return { title: item.title, originalTitle: undefined, language: undefined };
  const shown = [item.translations?.en?.title, item.summary_short].map((text) => text?.trim()).find(Boolean);
  if (shown === undefined) return { title: item.title, originalTitle: undefined, language: item.lang };
  return { title: shown, originalTitle: item.title, language: item.lang };
}

const newsItemWireSchema = z.object({
  id: z.number().int(),
  source_id: z.number().int().optional(),
  title: z.string(),
  lang: z.string().optional(),
  // Only the English title is kept: the translated body of the article never lands in a recording.
  translations: z
    .object({ en: z.object({ title: z.string().optional() }).optional() })
    .optional()
    .catch(undefined),
  // A malformed link drops the link of that item, not the page.
  url: z
    .url({ protocol: /^https?$/ })
    .optional()
    .catch(undefined),
  importance_score: z.number().int().min(0).max(100),
  coins: z.array(z.string()).optional(),
  // Only the coin and equity entities are kept: the other types (persons, countries) are not read.
  entities: z
    .array(entityWireSchema)
    .optional()
    .transform((list) =>
      list?.filter((entity) => (entity.type === "coin" && entity.symbol !== undefined) || entity.type === "equity"),
    ),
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
  // A coin Angler does not know answers 200 with `items: null`.
  items: z
    .array(newsItemWireSchema)
    .nullable()
    .transform((items) => items ?? []),
  next_cursor: z.string().nullish(),
});

export type NewsPage = { items: NewsItem[]; nextCursor: string | null };

export const newsPageSchema = newsPageWireSchema.transform((page): NewsPage => ({
  items: page.items.map((item): NewsItem => ({
    id: item.id,
    sourceId: item.source_id,
    ...englishTitle(item),
    url: item.url,
    importanceScore: item.importance_score,
    coins: item.coins ?? [],
    coinEntities: (item.entities ?? [])
      .filter((entity) => entity.type === "coin")
      .map((entity): NewsCoin => ({
        name: entity.name,
        symbol: normalizeSymbol(entity.symbol ?? ""),
        canonicalId: entity.canonical_id,
        confidence: entity.confidence,
      })),
    equityEntities: (item.entities ?? [])
      .filter((entity) => entity.type === "equity")
      .map((entity): NewsEquity => ({
        name: entity.name,
        symbol: entity.symbol,
        canonicalId: entity.canonical_id,
        confidence: entity.confidence,
      })),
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
