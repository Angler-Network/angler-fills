import { getConfig } from "@/lib/config/config";
import { buildOpenApi } from "@/lib/seo/api-docs/openapi";
import { readApiRoutes, siteOrigin } from "@/lib/seo/api-docs/read-docs";

export const dynamic = "force-dynamic";

const DOCUMENT_CACHE = { "cache-control": "public, max-age=300" };

export async function GET(): Promise<Response> {
  const config = getConfig();
  const document = buildOpenApi({ baseUrl: siteOrigin(config), routes: await readApiRoutes(config) });
  return Response.json(document, { headers: DOCUMENT_CACHE });
}
