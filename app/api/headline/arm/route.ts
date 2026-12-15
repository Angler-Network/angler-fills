import { pollNews } from "@/lib/headline/arm/poll/arm-news";
import { armResponse } from "@/lib/headline/arm/poll/arm-route";

export const dynamic = "force-dynamic";

/** One poll of an armed rule: the news of the token that is new since the cursor and matches the rule. Live mode only. */
export function GET(request: Request): Promise<Response> {
  return armResponse(request, false, (query) => pollNews(query));
}
