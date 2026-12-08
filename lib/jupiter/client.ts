import "server-only";
import { getConfig } from "@/lib/config";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import type { SwapSettings } from "@/lib/swap/env";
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
 * The swap body. The quote goes back to Jupiter as received; no fee account is ever set. The compute unit limit is
 * simulated by Jupiter, and the priority fee is bounded: a transaction with no compute budget is one a wallet cannot
 * predict.
 */
function buildSwapBody(quote: JupiterQuote, userPublicKey: string, priorityFee: SwapSettings["priorityFee"]) {
  if (quote.platformFee != null)
    throw new JupiterError("A quote with a platform fee is not accepted.", HTTP_BAD_REQUEST);
  return {
    quoteResponse: quote,
    userPublicKey,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: {
      priorityLevelWithMaxLamports: { priorityLevel: priorityFee.level, maxLamports: priorityFee.maxLamports },
    },
  };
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

export async function fetchQuote(request: QuoteRequest): Promise<JupiterQuote> {
  const config = getConfig();
  const response = await fetch(buildQuoteUrl(config.jupiterApiBaseUrl, request), {
    headers: headers(config.jupiterApiKey),
    cache: "no-store",
    signal: AbortSignal.timeout(config.upstreamTimeoutMs),
  });
  return quoteSchema.parse(await readJson(response));
}

export async function fetchSwapTransaction(quote: JupiterQuote, userPublicKey: string) {
  const config = getConfig();
  const response = await fetch(`${config.jupiterApiBaseUrl.replace(/\/+$/, "")}/swap`, {
    method: "POST",
    headers: { ...headers(config.jupiterApiKey), "content-type": "application/json" },
    body: JSON.stringify(buildSwapBody(quote, userPublicKey, config.swap.priorityFee)),
    cache: "no-store",
    signal: AbortSignal.timeout(config.upstreamTimeoutMs),
  });
  const swap = swapResponseSchema.parse(await readJson(response));
  return { transaction: swap.swapTransaction, lastValidBlockHeight: swap.lastValidBlockHeight };
}
