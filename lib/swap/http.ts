import "server-only";
import { json } from "@/lib/api/json";
import { HTTP_SERVICE_UNAVAILABLE } from "@/lib/http-status";
import { errorResponse } from "@/lib/jupiter/http";
import { RpcError } from "@/lib/solana/rpc";
import { SwapSendError } from "./send";

/** `errorResponse` of the Jupiter calls, plus the Solana RPC failing. The RPC's own text never leaves the server. */
export function swapErrorResponse(error: unknown) {
  if (error instanceof RpcError) {
    return json(
      { error: "The Solana network service is unavailable. Nothing was signed or sent." },
      HTTP_SERVICE_UNAVAILABLE,
    );
  }
  return errorResponse(error);
}

export function sendErrorResponse(error: unknown) {
  if (error instanceof SwapSendError) {
    return json({ error: error.message, ...(error.signature ? { signature: error.signature } : {}) }, error.status);
  }
  return swapErrorResponse(error);
}
