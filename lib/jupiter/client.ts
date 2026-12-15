import "server-only";
import { getConfig } from "@/lib/config/config";
import { HTTP_BAD_REQUEST } from "@/lib/shared/http-status";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import type { QuoteRequest } from "./requests";
import { jupiterErrorSchema, quoteSchema, swapResponseSchema, type JupiterQuote } from "./schema";

export class JupiterError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The quote query. It carries no fee, referral or platform-fee parameter: the swap costs only what the route costs. */
export function buildQuoteUrl(baseUrl: string, request: QuoteRequest): URL {
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/quote`);
  url.searchParams.set("inputMint", request.inputMint);
  url.searchParams.set("outputMint", request.outputMint);
  url.searchParams.set("amount", request.amount);
  if (request.slippageBps !== undefined) url.searchParams.set("slippageBps", String(request.slippageBps));
  return url;
}

/**
 * The swap body. The quote goes back to Jupiter as received; no fee account is ever set. Jupiter's own compute budget
 * is not asked for: `prepareSwap` replaces the limits and the price of the transaction with ones sized from its
 * simulation, so there is one source of each.
 */
function buildSwapBody(quote: JupiterQuote, userPublicKey: string) {
  if (quote.platformFee != null)
    throw new JupiterError("A quote with a platform fee is not accepted.", HTTP_BAD_REQUEST);
  return { quoteResponse: quote, userPublicKey };
}

function headers(apiKey: string | undefined): Record<string, string> {
  return apiKey ? { "x-api-key": apiKey, accept: "application/json" } : { accept: "application/json" };
}

async function readJson(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = jupiterErrorSchema.safeParse(body);
    throw new JupiterError(error.success ? error.data.error : "Jupiter request failed.", response.status);
  }
  return body;
}

/** Enough for every pair and size asked within the share window. */
const SHARED_QUOTES_MAX = 500;
let shared: TtlCache<JupiterQuote> | undefined;

/**
 * One quote per request: an identical request within `quoteShareSeconds` gets the same answer, so the headline page and
 * the swap card price the same swap from the same quote, not from two reads a few bps apart. A failure is not kept.
 */
export function fetchQuote(request: QuoteRequest): Promise<JupiterQuote> {
  const config = getConfig();
  const url = buildQuoteUrl(config.jupiterApiBaseUrl, request);
  shared ??= new TtlCache<JupiterQuote>(config.quoteShareSeconds * MS_PER_SECOND, 0, SHARED_QUOTES_MAX);
  return shared.get(url.toString(), async () => {
    const response = await fetch(url, {
      headers: headers(config.jupiterApiKey),
      cache: "no-store",
      signal: AbortSignal.timeout(config.upstreamTimeoutMs),
    });
    return quoteSchema.parse(await readJson(response));
  });
}

export async function fetchSwapTransaction(quote: JupiterQuote, userPublicKey: string) {
  const config = getConfig();
  const response = await fetch(`${config.jupiterApiBaseUrl.replace(/\/+$/, "")}/swap`, {
    method: "POST",
    headers: { ...headers(config.jupiterApiKey), "content-type": "application/json" },
    body: JSON.stringify(buildSwapBody(quote, userPublicKey)),
    cache: "no-store",
    signal: AbortSignal.timeout(config.upstreamTimeoutMs),
  });
  const swap = swapResponseSchema.parse(await readJson(response));
  return { transaction: swap.swapTransaction, lastValidBlockHeight: swap.lastValidBlockHeight };
}
