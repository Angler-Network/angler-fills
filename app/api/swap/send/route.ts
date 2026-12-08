import type { NextRequest } from "next/server";
import { json } from "@/lib/api/json";
import { getConfig } from "@/lib/config";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import { sendErrorResponse } from "@/lib/swap/http";
import { sendSignedSwap } from "@/lib/swap/send";
import { sendRequestSchema } from "@/lib/swap/requests";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = sendRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid send request." }, HTTP_BAD_REQUEST);
  try {
    const signature = await sendSignedSwap(parsed.data.transaction, parsed.data.lastValidBlockHeight, getConfig());
    return json({ signature });
  } catch (error) {
    return sendErrorResponse(error);
  }
}
