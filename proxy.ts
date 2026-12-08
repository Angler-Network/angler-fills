import { type NextRequest, NextResponse } from "next/server";
import { json } from "@/lib/api/json";
import { getConfig } from "@/lib/config";
import { createRequestLimit } from "@/lib/rate-limit/request-limit";

let limit: ReturnType<typeof createRequestLimit> | undefined;

export function proxy(request: NextRequest): NextResponse {
  limit ??= createRequestLimit(getConfig().rateLimit);
  const decision = limit(request.nextUrl.pathname, request.headers, Date.now());
  if (decision.allowed) return NextResponse.next();
  return json({ error: "Too many requests. Try again in a moment." }, 429, {
    "retry-after": String(decision.retryAfterSeconds),
  });
}

export const config = { matcher: "/api/:path*" };
