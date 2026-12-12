import "server-only";
import { describeError } from "@/lib/api/describe-error";
import { json } from "@/lib/api/json";
import { queryParams } from "@/lib/api/query-route";
import { type ArmAnswer, type ArmQuery, armQuerySchema } from "@/lib/headline/arm/api";
import { invalidRule } from "./backtest-failure";
import { toArmFailure, wrongMode } from "./arm-failure";
import { getConfig } from "@/lib/config";

type Read = (query: ArmQuery) => Promise<ArmAnswer>;

/**
 * The body of the two arm routes: validate the query, refuse the wrong mode, answer `{ error }` with a fixed text on a
 * failure. Upstream texts only reach the log, and never carry a key.
 */
export async function armResponse(request: Request, needsDemo: boolean, read: Read): Promise<Response> {
  const query = armQuerySchema.safeParse(queryParams(request));
  if (!query.success) {
    const failure = invalidRule(query.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
    return json(failure.body, failure.status);
  }
  if (getConfig().demoMode !== needsDemo) {
    const failure = wrongMode(
      needsDemo
        ? "A recorded headline can be replayed in demo mode only."
        : "Polling is off in demo mode. Replay a recorded headline instead.",
    );
    return json(failure.body, failure.status);
  }
  try {
    return json(await read(query.data));
  } catch (error) {
    const failure = toArmFailure(error);
    console.error("arm failed:", failure.kind, describeError(error));
    return json(failure.body, failure.status, failure.headers);
  }
}
