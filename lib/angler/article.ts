import { z } from "zod";

/** The news article as our own routes carry it. A route that needs more or less builds its own with `extend` or `omit`. */
export const newsArticleSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  url: z.string().nullable(),
  importanceScore: z.number().int(),
  publishedAt: z.string(),
  ingestedAt: z.string(),
});
