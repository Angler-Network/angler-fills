import { describeError } from "@/lib/api/errors/describe-error";
import { failureResponse } from "@/lib/api/errors/api-error";
import { queryRoute } from "@/lib/api/query-route";
import { toArmFailure } from "@/lib/headline/arm/poll/arm-failure";
import { readNewsProfile } from "@/lib/headline/ingest/news-profile";
import { profileQuerySchema } from "@/lib/headline/schema/profile";

export const dynamic = "force-dynamic";

/** How many headlines a token has in the backtest window, by importance, and the same count for the tokens the form offers. */
export function GET(request: Request): Promise<Response> {
  return queryRoute(request, profileQuerySchema, {
    read: ({ token }) => readNewsProfile(token),
    onError: (error) => {
      const failure = toArmFailure(error);
      console.error("news profile failed:", failure.body.error, describeError(error));
      return failureResponse(failure);
    },
  });
}
