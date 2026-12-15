import "server-only";
import { type ApiFailure, apiFailure, failureResponse } from "@/lib/api/errors/api-error";
import { toJupiterFailure } from "@/lib/jupiter/http";
import { RpcError } from "@/lib/solana/rpc";
import { SwapSendError } from "./send";

/** The Jupiter failures, plus the Solana RPC failing. The RPC's own text never leaves the server. */
function toSwapFailure(error: unknown): ApiFailure {
  if (error instanceof RpcError) {
    return apiFailure("upstream_failed", "The Solana network service is unavailable. Nothing was signed or sent.");
  }
  return toJupiterFailure(error);
}

export function swapErrorResponse(error: unknown): Response {
  return failureResponse(toSwapFailure(error));
}

export function sendErrorResponse(error: unknown): Response {
  if (error instanceof SwapSendError) {
    return failureResponse(
      apiFailure(error.code, error.message, error.signature ? { signature: error.signature } : {}),
    );
  }
  return swapErrorResponse(error);
}
