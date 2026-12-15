import { noPoolFor } from "@/lib/coingecko/http";
import { poolQuerySchema } from "@/lib/pretrade/api";
import { readMainPool } from "@/lib/pretrade/market";
import { pretradeResponse } from "@/lib/api/pretrade-route";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return pretradeResponse(
    request,
    poolQuerySchema,
    ({ token }) => readMainPool(token),
    ({ token }) => noPoolFor(token),
  );
}
