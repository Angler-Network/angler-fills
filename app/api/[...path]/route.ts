import type { NextRequest } from "next/server";
import { apiFailure, failureResponse } from "@/lib/api/errors/api-error";

export const dynamic = "force-dynamic";

/** Every /api path no other route owns answers the JSON error envelope, not the HTML 404 page. */
function notFound(request: NextRequest): Response {
  return failureResponse(apiFailure("not_found", `No API route answers ${request.nextUrl.pathname}.`));
}

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
