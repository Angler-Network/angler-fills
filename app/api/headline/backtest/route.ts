import { describeError } from "@/lib/api/describe-error";
import { json } from "@/lib/api/json";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { queryParams } from "@/lib/api/query-route";
import { backtestQuerySchema } from "@/lib/headline/api";
import { invalidRule, toBacktestFailure } from "@/lib/headline/ingest/backtest-failure";
import { cachedBacktest } from "@/lib/headline/ingest/backtest-cache";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const rule = backtestQuerySchema.safeParse(queryParams(request));
  if (!rule.success) {
    const failure = invalidRule(rule.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
    return json(failure.body, failure.status);
  }
  try {
    return json(await retryOnTimeout(() => cachedBacktest(rule.data)));
  } catch (error) {
    const failure = toBacktestFailure(error);
    console.error("backtest failed:", failure.kind, describeError(error));
    return json(failure.body, failure.status, failure.headers);
  }
}
