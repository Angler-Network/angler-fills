import { CoingeckoError } from "@/lib/coingecko/errors";

const HTTP_NOT_FOUND = 404;

/** A 404 means Coingecko has no such pool or series: the swap then has no market price. Any other failure stops the report. */
export async function getOrNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof CoingeckoError && error.kind === "http" && error.status === HTTP_NOT_FOUND) return null;
    throw error;
  }
}
