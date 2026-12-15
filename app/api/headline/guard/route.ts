import { readGuardInputs } from "@/lib/headline/ingest/guard-inputs";
import { poolQuerySchema } from "@/lib/pretrade/api";
import { pretradeResponse } from "@/lib/api/pretrade-route";

export const dynamic = "force-dynamic";

/** The pool and the prices an armed rule's guard runs on. */
export function GET(request: Request): Promise<Response> {
  return pretradeResponse(request, poolQuerySchema, ({ token }) => readGuardInputs(token));
}
