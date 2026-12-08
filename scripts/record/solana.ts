import { z } from "zod";
import { writeTransactionFixture } from "@/lib/solana/transaction-fixtures";
import { RATE_LIMIT_RETRIES, RATE_LIMIT_WAIT_MS, REQUEST_INTERVAL_MS } from "./criteria";

const HTTP_TOO_MANY_REQUESTS = 429;
const MAX_SUPPORTED_TRANSACTION_VERSION = 0;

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Errors name the signature only: the RPC url can carry a provider key. */
export async function recordTransaction(rpcUrl: string, signature: string, fixturesDir: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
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
    if (response.status === HTTP_TOO_MANY_REQUESTS && attempt < RATE_LIMIT_RETRIES) {
      await sleep(RATE_LIMIT_WAIT_MS * (attempt + 1));
      continue;
    }
    if (!response.ok) throw new Error(`Solana RPC answered ${response.status} for transaction ${signature}`);
    const body: unknown = await response.json();
    const parsed = transactionResponse.safeParse(body);
    if (!parsed.success || parsed.data.result === null) {
      throw new Error(`Solana RPC has no usable transaction ${signature}: the node may have pruned it`);
    }
    await writeTransactionFixture(signature, body, fixturesDir);
    return;
  }
}
