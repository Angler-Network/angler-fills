import type { NextRequest } from "next/server";
import { failureResponse, invalidInput } from "@/lib/api/api-error";
import { json } from "@/lib/api/json";
import { getConfig } from "@/lib/config/config";
import { sendErrorResponse } from "@/lib/swap/http";
import { confirmRequestSchema } from "@/lib/swap/requests";
import { confirmSentSwap } from "@/lib/swap/send";

export const dynamic = "force-dynamic";

/** Reads a swap's signature on our RPC until it is confirmed, failed or expired. It sends nothing. */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = confirmRequestSchema.safeParse(body);
  if (!parsed.success) return failureResponse(invalidInput("invalid_body", parsed.error.issues, body));
  try {
    const signature = await confirmSentSwap(parsed.data.signature, parsed.data.lastValidBlockHeight, getConfig());
    return json({ signature });
  } catch (error) {
    return sendErrorResponse(error);
  }
}
