import { z } from "zod";
import { API_ERROR_CODES } from "./error-codes";

/**
 * The body of every error an /api route answers. A client branches on `error`, shows `message` to a person and puts
 * each entry of `fields` next to its input.
 */
export const apiErrorSchema = z.object({
  error: z.enum(API_ERROR_CODES).describe("A snake_case code from the table of error codes."),
  message: z.string().describe("One sentence for a person."),
  fields: z
    .record(z.string(), z.string())
    .optional()
    .describe("Set by invalid_query and invalid_body: each query parameter or body field and what is wrong with it."),
  signature: z
    .string()
    .optional()
    .describe("Set by the swap routes when the swap has a transaction signature to look up."),
});

export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

const messageSchema = z.object({ message: z.string() });

/** The sentence a failed answer carries, for the page to show. Undefined when the body is not one of ours. */
export function readErrorMessage(body: unknown): string | undefined {
  const parsed = messageSchema.safeParse(body);
  return parsed.success ? parsed.data.message : undefined;
}
