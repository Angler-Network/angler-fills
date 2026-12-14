import { z } from "zod";

const publisherGroupSchema = z.object({
  /** The host of the article links, lowercase and without a leading `www.`. Null for the headlines with no link. */
  domain: z.string().nullable(),
  /** Headlines of this domain: the ones left out. */
  out: z.number().int(),
  /** Headlines of the other domains: the ones left. */
  left: z.number().int(),
  /** Median gross move of the headlines left, in bps in the rule's direction. Null when none is left. */
  medianLeftBps: z.string().nullable(),
  newsIds: z.array(z.string()),
});

/** The median gross move of the priced headlines with each article domain left out in turn, next to the one of all of them. */
export const byPublisherSchema = z.object({
  baseline: z.object({ n: z.number().int(), medianBps: z.string().nullable() }),
  /** Most headlines first, then by domain name; the headlines with no link last among equals. */
  domains: z.array(publisherGroupSchema),
});

export type ByPublisher = z.infer<typeof byPublisherSchema>;
export type PublisherGroup = ByPublisher["domains"][number];
