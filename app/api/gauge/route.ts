import { gaugeQuerySchema } from "@/lib/gauge/api";
import { readGauge } from "@/lib/gauge/read";
import { pretradeResponse } from "@/lib/api/pretrade-route";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return pretradeResponse(request, gaugeQuerySchema, ({ token }) => readGauge(token));
}
