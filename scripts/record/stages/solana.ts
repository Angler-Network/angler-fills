import { z } from "zod";
import { HTTP_TOO_MANY_REQUESTS } from "@/lib/shared/http-status";
import { writeTransactionFixture } from "@/lib/solana/transaction/transaction-fixtures";
import { REQUEST_INTERVAL_MS } from "../criteria";
import { retryOnRateLimit, sleep } from "../retry";
import { MAX_SUPPORTED_TRANSACTION_VERSION } from "@/lib/solana/transaction/transaction-version";

const transactionResponse = z.object({
  result: z
    .object({
      slot: z.number(),
      blockTime: z.number().nullable(),
      meta: z.object({ fee: z.number().int() }).passthrough(),
    })
    .passthrough()
    .nullable(),
});

class SolanaRateLimited extends Error {}

async function fetchTransaction(rpcUrl: string, signature: string): Promise<unknown> {
  await sleep(REQUEST_INTERVAL_MS);
  let response: Response;
  try {
    response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION }],
      }),
    });
  } catch {
    throw new Error(`Solana RPC did not answer for transaction ${signature}`);
  }
  if (response.status === HTTP_TOO_MANY_REQUESTS) throw new SolanaRateLimited();
  if (!response.ok) throw new Error(`Solana RPC answered ${response.status} for transaction ${signature}`);
  return response.json();
}

/** Errors name the signature only: the RPC url can carry a provider key. */
export async function recordTransaction(rpcUrl: string, signature: string, fixturesDir: string): Promise<void> {
  let body: unknown;
  try {
    body = await retryOnRateLimit(
      () => fetchTransaction(rpcUrl, signature),
      (e) => e instanceof SolanaRateLimited,
    );
  } catch (error) {
    if (error instanceof SolanaRateLimited) throw new Error(`Solana RPC rate limit for transaction ${signature}`);
    throw error;
  }
  const parsed = transactionResponse.safeParse(body);
  if (!parsed.success || parsed.data.result === null) {
    throw new Error(`Solana RPC has no usable transaction ${signature}: the node may have pruned it`);
  }
  await writeTransactionFixture(signature, body, fixturesDir);
}
