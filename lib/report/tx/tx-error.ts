import { type ApiFailure, apiFailure } from "@/lib/api/errors/api-error";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { toReportFailure } from "../ingest/report-error";
import { TxReadError } from "./build-tx-report";

/** The signature in the path is not a transaction signature. */
export const invalidSignature = (): ApiFailure =>
  apiFailure("invalid_signature", "The signature is not a base58 Solana transaction signature.", {
    fields: { signature: "must be a base58 Solana transaction signature, 86 to 88 characters" },
  });

/** Fixed texts: an RPC url can carry a provider key, and an upstream error can name a path with the wallet. */
export function toTxFailure(error: unknown, demoMode: boolean): ApiFailure {
  if (error instanceof TxReadError) {
    if (error.kind === "rpc_failed") {
      return apiFailure(
        "upstream_failed",
        "The Solana RPC did not answer with the transaction. Try again in a moment.",
      );
    }
    return demoMode
      ? apiFailure("no_demo_data", "Demo mode has no recording of this transaction.")
      : apiFailure("no_transaction", "The Solana RPC has no transaction with this signature.");
  }
  if (error instanceof CoingeckoError && error.kind === "fixture") {
    return apiFailure("no_demo_data", "Demo mode has no recorded market data for this transaction.");
  }
  return toReportFailure(error);
}
