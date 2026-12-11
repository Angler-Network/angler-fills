import { z } from "zod";

/** The news article as our own routes carry it. A route that needs more or less builds its own with `extend` or `omit`. */
export const newsArticleSchema = z.object({
  id: z.number().int(),
  /** In English: see `NewsItem.title`. */
  title: z.string(),
  /** The publisher's title and its language code, only when `title` is not the publisher's own. */
  originalTitle: z.string().optional(),
  language: z.string().optional(),
  /** Uppercase symbols of the coins Angler tagged the article with. */
  coins: z.array(z.string()).optional(),
  url: z.string().nullable(),
  importanceScore: z.number().int(),
  publishedAt: z.string(),
  ingestedAt: z.string(),
});

/** The fields of a route's article that come from the headline, as `newsArticleSchema` has them. */
export function headlineFields(item: {
  title: string;
  originalTitle?: string | undefined;
  language?: string | undefined;
  coins: string[];
}) {
  return {
    title: item.title,
    coins: item.coins,
    ...(item.originalTitle !== undefined && { originalTitle: item.originalTitle }),
    ...(item.language !== undefined && { language: item.language }),
  };
}
