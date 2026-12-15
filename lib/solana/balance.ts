import "server-only";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { RpcError, rpcCall } from "./rpc";
import { rpcGate } from "./transaction/transaction-fee";

/** The RPC did not serve the read within its tries. The RPC's own text never reaches the browser. */
export class BalanceUnavailableError extends Error {
  constructor(message = "The balance could not be read from Solana right now.") {
    super(message);
  }
}

const lamportsSchema = z.object({ value: z.number().int().nonnegative() });

/** The parsed token accounts of `getTokenAccountsByOwner`: only the integer amount of each. */
export const tokenAccountsSchema = z.object({
  value: z.array(
    z.object({
      account: z.object({
        data: z.object({
          parsed: z.object({ info: z.object({ tokenAmount: z.object({ amount: z.string().regex(/^\d+$/) }) }) }),
        }),
      }),
    }),
  ),
});

type BalanceConfig = Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs" | "solanaRpc" | "solMint">;

async function readOnce(owner: string, mint: string, config: BalanceConfig): Promise<string> {
  const rpc = { solanaRpcUrl: config.solanaRpcUrl, upstreamTimeoutMs: config.solanaRpc.tryTimeoutMs };
  if (mint === config.solMint) {
    const { value } = await rpcCall("getBalance", [owner], lamportsSchema, rpc);
    return String(value);
  }
  const { value } = await rpcCall(
    "getTokenAccountsByOwner",
    [owner, { mint }, { encoding: "jsonParsed" }],
    tokenAccountsSchema,
    rpc,
  );
  return value.reduce((sum, { account }) => sum + BigInt(account.data.parsed.info.tokenAmount.amount), 0n).toString();
}

/**
 * What `owner` holds of `mint`, in base units, read from our RPC at the commitment the RPC defaults to. SOL is the
 * native balance (the wrapped SOL mint stands for it in the swap card). It tries up to `1 + retries` times, each when
 * the shared RPC gate lets it start, so a balance read never adds to a report's rate limit trouble.
 */
export async function readBalance(owner: string, mint: string, config: BalanceConfig): Promise<string> {
  const calls = rpcGate(config);
  const deadline = Date.now() + config.upstreamTimeoutMs;
  for (let tried = 0; tried <= config.solanaRpc.retries; tried++) {
    if (!(await calls.enter(deadline - Date.now()))) break;
    try {
      const amount = await readOnce(owner, mint, config);
      calls.served();
      return amount;
    } catch (error) {
      // A JSON-RPC error with a code is a refusal of this call: another try gives the same.
      if (error instanceof RpcError && error.code !== undefined) break;
      calls.limited();
    }
  }
  throw new BalanceUnavailableError();
}
