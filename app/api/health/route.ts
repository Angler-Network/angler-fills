import { type Health } from "@/lib/api/health-schema";
import { getConfig } from "@/lib/config/config";

export const dynamic = "force-dynamic";

/** Calls no upstream. It fails with 500 when the environment is invalid, so a bad deploy is unhealthy at once. */
export function GET(): Response {
  const { appCommit } = getConfig();
  const health: Health = { status: "ok", commit: appCommit ?? null };
  return Response.json(health);
}
