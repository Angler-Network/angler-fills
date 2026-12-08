import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Calls no upstream. It fails with 500 when the environment is invalid, so a bad deploy is unhealthy at once. */
export function GET(): Response {
  const { appCommit } = getConfig();
  return Response.json({ status: "ok", commit: appCommit ?? null });
}
