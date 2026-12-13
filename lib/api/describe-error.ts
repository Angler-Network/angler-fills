import { AnglerError } from "@/lib/angler/errors";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { RpcError } from "@/lib/solana/rpc";

/** The log text of a failure. The texts of our upstream errors never carry a key or a url; any other error is logged by type only. */
export function describeError(error: unknown): string {
  if (error instanceof CoingeckoError || error instanceof AnglerError) return error.message;
  if (error instanceof RpcError)
    return `Solana RPC error${error.code === undefined ? "" : ` ${error.code}`}: ${error.message}`;
  return error instanceof Error ? error.name : "unknown error";
}
