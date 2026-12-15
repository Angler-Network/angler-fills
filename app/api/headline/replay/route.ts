import { replayNews } from "@/lib/headline/arm/poll/arm-news";
import { armResponse } from "@/lib/headline/arm/poll/arm-route";

export const dynamic = "force-dynamic";

/** The newest recorded headline of the token that matches the rule. Demo mode only. */
export function GET(request: Request): Promise<Response> {
  return armResponse(request, true, (query) => replayNews(query));
}
