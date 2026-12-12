import { failureResponse, invalidInput } from "@/lib/api/api-error";
import { describeError } from "@/lib/api/describe-error";
import { json } from "@/lib/api/json";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { queryParams } from "@/lib/api/query-route";
import { backtestQuerySchema } from "@/lib/headline/api";
import { toBacktestFailure } from "@/lib/headline/ingest/backtest-failure";
import { lockedBacktest } from "@/lib/headline/ingest/locked-backtest";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const params = queryParams(request);
  const rule = backtestQuerySchema.safeParse(params);
  if (!rule.success) return failureResponse(invalidInput("invalid_query", rule.error.issues, params));
  try {
    return json(await retryOnTimeout(() => lockedBacktest(rule.data)));
  } catch (error) {
    const failure = toBacktestFailure(error);
    console.error("backtest failed:", failure.body.error, describeError(error));
    return failureResponse(failure);
  }
}
