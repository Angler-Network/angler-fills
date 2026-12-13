import { z } from "zod";

/** The answer of /api/health: the build that runs. It calls no upstream service. */
export const healthSchema = z.object({
  status: z.literal("ok"),
  commit: z.string().nullable(),
});

export type Health = z.infer<typeof healthSchema>;
