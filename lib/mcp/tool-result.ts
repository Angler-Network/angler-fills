import type { CallToolResult } from "@modelcontextprotocol/server";
import type { ApiFailure } from "@/lib/api/errors/api-error";
import { roundDecimals } from "@/lib/api/round-decimals";
import { roundFigures } from "./round-figures";

/** A result with the figures twice: as structured content for a program, and as JSON text for a client that shows text. */
export function toolOk<T extends Record<string, unknown>>(figures: T): CallToolResult & { structuredContent: T } {
  const output = roundFigures(roundDecimals(figures));
  return { content: [{ type: "text", text: JSON.stringify(output) }], structuredContent: output };
}

/** A failed call is the same `{ error, message, fields? }` an API route answers, as text: one shape for an agent to branch on. */
export function toolFailure({ body }: ApiFailure): CallToolResult {
  return { isError: true, content: [{ type: "text", text: JSON.stringify(body) }] };
}
