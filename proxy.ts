import { type NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/lib/config/config";
import { createRequestLimit } from "@/lib/rate-limit/request-limit";
import { tooManyRequests } from "@/lib/rate-limit/too-many-requests";

let limit: ReturnType<typeof createRequestLimit> | undefined;

export function proxy(request: NextRequest): NextResponse {
  limit ??= createRequestLimit(getConfig().rateLimit);
  const decision = limit(request.nextUrl.pathname, request.headers, Date.now());
  if (decision.allowed) return NextResponse.next();
  return tooManyRequests(decision);
}

export const config = { matcher: "/api/:path*" };
