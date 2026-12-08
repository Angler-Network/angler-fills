import { CoingeckoError } from "@/lib/coingecko/errors";
import { AnglerError } from "@/lib/angler/errors";
import { backtestQuerySchema } from "@/lib/headline/api";
import { invalidRule, toBacktestFailure } from "@/lib/headline/ingest/backtest-failure";
import { buildBacktest } from "@/lib/headline/ingest/build-backtest";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

export async function GET(request: Request): Promise<Response> {
  const rule = backtestQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!rule.success) {
    const failure = invalidRule(rule.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
    return Response.json(failure.body, { status: failure.status, headers: NO_STORE });
  }
  try {
    return Response.json(await buildBacktest(rule.data), { headers: NO_STORE });
  } catch (error) {
    // The texts of these errors never carry a key. Other errors are logged by type only.
    const known = error instanceof CoingeckoError || error instanceof AnglerError;
    const failure = toBacktestFailure(error);
    console.error("backtest failed:", failure.kind, known ? error.message : (error as Error).name);
    return Response.json(failure.body, { status: failure.status, headers: NO_STORE });
  }
}
