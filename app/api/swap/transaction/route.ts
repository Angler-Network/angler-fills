import type { NextRequest } from "next/server";
import { HTTP_BAD_REQUEST, HTTP_UNPROCESSABLE_ENTITY } from "@/lib/http-status";
import { fetchSwapTransaction } from "@/lib/jupiter/client";
import { json } from "@/lib/api/json";
import { getConfig } from "@/lib/config";
import { swapErrorResponse } from "@/lib/swap/http";
import { prepareSwap } from "@/lib/swap/prepare";
import { transactionRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

/**
 * Builds the swap, gives it limits and a price sized from its simulation, and simulates the exact bytes before they
 * leave the server. A swap that would fail, or that cannot be checked, is refused here with the reason: the wallet is
 * never asked to sign it.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = transactionRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid swap request." }, HTTP_BAD_REQUEST);
  try {
    const swap = await fetchSwapTransaction(parsed.data.quote, parsed.data.userPublicKey);
    const config = getConfig();
    const prepared = await prepareSwap(swap.transaction, parsed.data.userPublicKey, config);
    if (!prepared.ok) return json({ error: `${prepared.reason} Nothing was signed.` }, HTTP_UNPROCESSABLE_ENTITY);
    return json({
      transaction: prepared.transaction,
      lastValidBlockHeight: swap.lastValidBlockHeight,
      sendTimeoutSeconds: config.swap.confirm.clientWaitSeconds,
    });
  } catch (error) {
    return swapErrorResponse(error);
  }
}
