import type { NextRequest } from "next/server";
import { HTTP_BAD_REQUEST, HTTP_UNPROCESSABLE_ENTITY } from "@/lib/http-status";
import { fetchSwapTransaction } from "@/lib/jupiter/client";
import { json } from "@/lib/api/json";
import { getConfig } from "@/lib/config";
import { swapErrorResponse } from "@/lib/swap/http";
import { simulateSwap } from "@/lib/swap/simulate";
import { transactionRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

/**
 * Builds the swap and simulates the exact bytes before they leave the server. A swap that would fail is refused here,
 * with the reason: the wallet is never asked to sign it. A simulation that cannot run refuses too.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = transactionRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid swap request." }, HTTP_BAD_REQUEST);
  try {
    const swap = await fetchSwapTransaction(parsed.data.quote, parsed.data.userPublicKey);
    const config = getConfig();
    const simulation = await simulateSwap(swap.transaction, config);
    if (!simulation.ok) return json({ error: `${simulation.reason} Nothing was signed.` }, HTTP_UNPROCESSABLE_ENTITY);
    return json({ ...swap, sendTimeoutSeconds: config.swap.confirm.clientWaitSeconds });
  } catch (error) {
    return swapErrorResponse(error);
  }
}
