import { CoingeckoError } from "@/lib/coingecko/errors";
import { HTTP_NOT_FOUND } from "@/lib/shared/http-status";

/** True when Coingecko answered 404: it has no such token, pool or series. */
export function isCoingeckoNotFound(error: unknown): boolean {
  return error instanceof CoingeckoError && error.kind === "http" && error.status === HTTP_NOT_FOUND;
}

/** A 404 means Coingecko has no such pool or series: the swap then has no market price. Any other failure stops the report. */
export async function getOrNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (isCoingeckoNotFound(error)) return null;
    throw error;
  }
}
