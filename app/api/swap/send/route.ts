import type { NextRequest } from "next/server";
import { failureResponse, invalidInput } from "@/lib/api/errors/api-error";
import { json } from "@/lib/api/json";
import { getConfig } from "@/lib/config/config";
import { sendErrorResponse } from "@/lib/swap/transaction/http";
import { sendSignedSwap } from "@/lib/swap/transaction/send";
import { sendRequestSchema } from "@/lib/swap/transaction/requests";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = sendRequestSchema.safeParse(body);
  if (!parsed.success) return failureResponse(invalidInput("invalid_body", parsed.error.issues, body));
  try {
    const signature = await sendSignedSwap(parsed.data.transaction, parsed.data.lastValidBlockHeight, getConfig());
    return json({ signature });
  } catch (error) {
    return sendErrorResponse(error);
  }
}
