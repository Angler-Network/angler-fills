import { getConfig } from "@/lib/config/config";
import { buildLlmsTxt } from "@/lib/seo/llms-txt";
import { readApiRoutes, siteOrigin } from "@/lib/seo/api-docs/read-docs";

export const dynamic = "force-dynamic";

const DOCUMENT_CACHE = { "cache-control": "public, max-age=300" };

export async function GET(): Promise<Response> {
  const config = getConfig();
  const text = buildLlmsTxt({
    baseUrl: siteOrigin(config),
    routes: await readApiRoutes(config),
    rules: {
      marketPriceMaxGapMinutes: config.marketPriceMaxGapMinutes,
      thinLiquidityTradeShare: config.thinLiquidityTradeShare,
      newsDays: config.headline.newsDays,
    },
    rateLimit: config.rateLimit,
  });
  return new Response(text, { headers: { "content-type": "text/markdown; charset=utf-8", ...DOCUMENT_CACHE } });
}
