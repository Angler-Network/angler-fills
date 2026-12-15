import { getConfig } from "@/lib/config/config";
import { buildRobotsTxt } from "@/lib/seo/robots-txt";
import { siteOrigin } from "@/lib/seo/api-docs/read-docs";

export const dynamic = "force-dynamic";

const DOCUMENT_CACHE = { "cache-control": "public, max-age=3600" };

export function GET(): Response {
  return new Response(buildRobotsTxt(siteOrigin(getConfig())), {
    headers: { "content-type": "text/plain; charset=utf-8", ...DOCUMENT_CACHE },
  });
}
