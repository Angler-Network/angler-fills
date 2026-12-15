import { ImageResponse } from "next/og";
import { OgCard } from "@/components/seo/og-card";
import { HTTP_BAD_REQUEST, HTTP_INTERNAL_SERVER_ERROR } from "@/lib/shared/http-status";
import { queryParams } from "@/lib/api/query-route";
import { OG_IMAGE_SIZE } from "@/lib/seo/page-metadata";
import { pageTargetSchema } from "@/lib/seo/page-target";
import { readPageMeta } from "@/lib/seo/read-page-meta";

export const dynamic = "force-dynamic";

const CACHE = { "cache-control": "public, max-age=300, s-maxage=300" };

/** The link preview of a page: it names the page and its subject, and the text comes from the same read as the page's head. */
export async function GET(request: Request): Promise<Response> {
  const target = pageTargetSchema.safeParse(queryParams(request));
  if (!target.success)
    return new Response("Name a page: ?page=landing|headline|swap|report-entry|report.", { status: HTTP_BAD_REQUEST });
  try {
    const { heading, figure } = await readPageMeta(
      target.data.page === "swap" ? { page: "swap", token: target.data.token ?? null } : target.data,
    );
    return new ImageResponse(<OgCard heading={heading} figure={figure} />, { ...OG_IMAGE_SIZE, headers: CACHE });
  } catch (error) {
    console.error("og image failed:", error instanceof Error ? error.name : "unknown");
    return new Response("The preview image could not be drawn.", { status: HTTP_INTERNAL_SERVER_ERROR });
  }
}
