import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import { failureResponse, invalidInput } from "@/lib/api/errors/api-error";
import { json } from "@/lib/api/json";
import { queryParams } from "@/lib/api/query-route";
import { type ArmAnswer, type ArmQuery, armQuerySchema } from "@/lib/headline/arm/api";
import { toArmFailure, wrongMode } from "./arm-failure";
import { getConfig } from "@/lib/config/config";

type Read = (query: ArmQuery) => Promise<ArmAnswer>;

/**
 * The body of the two arm routes: validate the query, refuse the wrong mode, answer `{ error, message }` with a fixed text on a
 * failure. Upstream texts only reach the log, and never carry a key.
 */
export async function armResponse(request: Request, needsDemo: boolean, read: Read): Promise<Response> {
  const params = queryParams(request);
  const query = armQuerySchema.safeParse(params);
  if (!query.success) return failureResponse(invalidInput("invalid_query", query.error.issues, params));
  if (getConfig().demoMode !== needsDemo) {
    return failureResponse(
      wrongMode(
        needsDemo
          ? "A recorded headline can be replayed in demo mode only."
          : "Polling is off in demo mode. Replay a recorded headline instead.",
      ),
    );
  }
  try {
    return json(await read(query.data));
  } catch (error) {
    const failure = toArmFailure(error);
    console.error("arm failed:", failure.body.error, describeError(error));
    return failureResponse(failure);
  }
}
