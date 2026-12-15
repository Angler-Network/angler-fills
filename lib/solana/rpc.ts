import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";

/**
 * The Solana RPC refused or failed a call. The RPC url can carry a provider key, so the message of this error never
 * holds the url, and the routes never send it to the browser.
 */
export class RpcError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    /** The `data` of a JSON-RPC error: for a failed preflight, the transaction's error and logs. */
    readonly data?: unknown,
  ) {
    super(message);
  }
}

const rpcErrorSchema = z.object({
  error: z.object({ code: z.number(), message: z.string(), data: z.unknown().optional() }),
});

/** One JSON-RPC call. The answer is checked against `schema`; a timeout raises the `TimeoutError` the routes read. */
export async function rpcCall<T>(
  method: string,
  params: unknown[],
  schema: z.ZodType<T>,
  config: Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs">,
): Promise<T> {
  const response = await fetch(config.solanaRpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(config.upstreamTimeoutMs),
  });
  const body: unknown = await response.json().catch(() => null);
  const failure = rpcErrorSchema.safeParse(body);
  if (failure.success) throw new RpcError(failure.data.error.message, failure.data.error.code, failure.data.error.data);
  if (!response.ok) throw new RpcError(`The Solana RPC answered HTTP ${response.status}.`);
  const parsed = z.object({ result: schema }).safeParse(body);
  if (!parsed.success) throw new RpcError("The Solana RPC sent an answer this app does not understand.");
  return parsed.data.result;
}
