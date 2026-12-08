import "server-only";
import { AnglerError } from "@/lib/angler/errors";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { type ArmAnswer, type ArmQuery, armQuerySchema } from "@/lib/headline/arm/api";
import { invalidRule } from "./backtest-failure";
import { toArmFailure, wrongMode } from "./arm-failure";
import { getConfig } from "@/lib/config";

export const NO_STORE = { "cache-control": "no-store" };

type Read = (query: ArmQuery) => Promise<ArmAnswer>;

/**
 * The body of the two arm routes: validate the query, refuse the wrong mode, answer `{ error }` with a fixed text on a
 * failure. Upstream texts only reach the log, and never carry a key.
 */
export async function armResponse(request: Request, needsDemo: boolean, read: Read): Promise<Response> {
  const query = armQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) {
    const failure = invalidRule(query.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
    return Response.json(failure.body, { status: failure.status, headers: NO_STORE });
  }
  if (getConfig().demoMode !== needsDemo) {
    const failure = wrongMode(
      needsDemo
        ? "A recorded headline can be replayed in demo mode only."
        : "Polling is off in demo mode. Replay a recorded headline instead.",
    );
    return Response.json(failure.body, { status: failure.status, headers: NO_STORE });
  }
  try {
    return Response.json(await read(query.data), { headers: NO_STORE });
  } catch (error) {
    const known = error instanceof CoingeckoError || error instanceof AnglerError;
    const failure = toArmFailure(error);
    console.error("arm failed:", failure.kind, known ? error.message : (error as Error).name);
    return Response.json(failure.body, { status: failure.status, headers: NO_STORE });
  }
}
