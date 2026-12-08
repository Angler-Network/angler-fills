import type { NextRequest } from "next/server";
import { fetchSwapTransaction } from "@/lib/jupiter/client";
import { json } from "@/lib/api/json";
import { errorResponse } from "@/lib/jupiter/http";
import { transactionRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = transactionRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid swap request." }, 400);
  try {
    return json(await fetchSwapTransaction(parsed.data.quote, parsed.data.userPublicKey));
  } catch (error) {
    return errorResponse(error);
  }
}
