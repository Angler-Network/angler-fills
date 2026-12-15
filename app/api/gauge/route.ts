import { gaugeQuerySchema } from "@/lib/late-gauge/api";
import { readGauge } from "@/lib/late-gauge/read";
import { pretradeResponse } from "@/lib/api/pretrade-route";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return pretradeResponse(request, gaugeQuerySchema, ({ token }) => readGauge(token));
}
