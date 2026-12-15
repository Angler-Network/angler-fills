import { failureResponse, invalidInput } from "@/lib/api/errors/api-error";
import { describeError } from "@/lib/api/errors/describe-error";
import { json } from "@/lib/api/json";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { roundDecimals } from "@/lib/api/round-decimals";
import { queryParams } from "@/lib/api/query-route";
import { backtestQuerySchema } from "@/lib/headline/schema/api";
import { toBacktestFailure } from "@/lib/headline/ingest/backtest/backtest-failure";
import { cachedBacktest } from "@/lib/headline/ingest/backtest/backtest-cache";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const params = queryParams(request);
  const rule = backtestQuerySchema.safeParse(params);
  if (!rule.success) return failureResponse(invalidInput("invalid_query", rule.error.issues, params));
  try {
    return json(roundDecimals(await retryOnTimeout(() => cachedBacktest(rule.data))));
  } catch (error) {
    const failure = toBacktestFailure(error);
    console.error("backtest failed:", failure.body.error, describeError(error));
    return failureResponse(failure);
  }
}
