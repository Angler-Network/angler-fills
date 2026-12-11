import { AnglerError } from "@/lib/angler/errors";
import { CoingeckoError } from "@/lib/coingecko/errors";

function isTimeout(error: unknown): boolean {
  return (error instanceof CoingeckoError || error instanceof AnglerError) && error.kind === "timeout";
}

/**
 * Runs the read, and once more when a provider did not answer in time: a slow answer is usually a slow moment, and the
 * second try finds the answers that did come in the Coingecko answer cache, so it reads only what is missing. Any
 * other failure is the caller's to report.
 */
export async function retryOnTimeout<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isTimeout(error)) throw error;
    return run();
  }
}
