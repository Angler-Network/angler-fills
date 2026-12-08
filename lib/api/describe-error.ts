import { AnglerError } from "@/lib/angler/errors";
import { CoingeckoError } from "@/lib/coingecko/errors";

/** The log text of a failure. The texts of our upstream errors never carry a key; any other error is logged by type only. */
export function describeError(error: unknown): string {
  if (error instanceof CoingeckoError || error instanceof AnglerError) return error.message;
  return error instanceof Error ? error.name : "unknown error";
}
