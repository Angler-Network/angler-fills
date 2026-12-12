import { describeError } from "@/lib/api/describe-error";
import { json } from "@/lib/api/json";
import { queryRoute } from "@/lib/api/query-route";
import { toArmFailure } from "@/lib/headline/ingest/arm-failure";
import { readNewsProfile } from "@/lib/headline/ingest/news-profile";
import { profileQuerySchema } from "@/lib/headline/profile";

export const dynamic = "force-dynamic";

/** How many headlines a token has in the backtest window, by importance, and the same count for the tokens the form offers. */
export function GET(request: Request): Promise<Response> {
  return queryRoute(request, profileQuerySchema, {
    invalid: "Invalid token.",
    read: ({ token }) => readNewsProfile(token),
    onError: (error) => {
      const failure = toArmFailure(error);
      console.error("news profile failed:", failure.kind, describeError(error));
      return json(failure.body, failure.status, failure.headers);
    },
  });
}
