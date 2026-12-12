import { z } from "zod";

/**
 * Where the figures of an API answer come from and when they were read, so the page can say it next to them.
 * The server builds it; the page never invents a source or a time. The id names it in the OpenAPI document, where every
 * answer refers to it instead of repeating it.
 */
export const provenanceSchema = z
  .object({
    /** Short name of the source, for the line next to a figure. */
    source: z.string(),
    /** The provider's endpoint, for the tooltip. */
    endpoint: z.string(),
    /** ISO time the server read the figures. In demo mode: when the fixtures were recorded. */
    readAt: z.iso.datetime(),
    /**
     * Set when the figures come from several upstream answers read at different times: `readAt` is the oldest of them and
     * this is the newest. Absent when there is one read time.
     */
    newestReadAt: z.iso.datetime().optional(),
    /**
     * ISO time the server answered, by the server's clock. With `readAt` it gives the age of the figures at that moment
     * without the browser's clock, which can be minutes off. Absent in demo mode and in a read with no server clock.
     */
    servedAt: z.iso.datetime().optional(),
    mode: z.enum(["live", "demo"]),
    /** Seconds the server may serve this read again, so the figures can be that much older than `readAt`. Null in demo mode. */
    cacheSeconds: z.number().int().nonnegative().nullable(),
  })
  .meta({ id: "Provenance" });

export type Provenance = z.infer<typeof provenanceSchema>;
