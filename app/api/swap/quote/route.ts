import type { NextRequest } from "next/server";
import { HTTP_BAD_REQUEST } from "@/lib/http-status";
import { fetchQuote } from "@/lib/jupiter/client";
import { json } from "@/lib/api/json";
import { errorResponse } from "@/lib/jupiter/http";
import { quoteRequestSchema } from "@/lib/jupiter/requests";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = quoteRequestSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ error: "Invalid quote request." }, HTTP_BAD_REQUEST);
  try {
    return json(await fetchQuote(parsed.data));
  } catch (error) {
    return errorResponse(error);
  }
}
