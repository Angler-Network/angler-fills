import "server-only";
import type { Metadata } from "next";
import { getConfig } from "@/lib/config/config";
import { canonicalPath, ogImagePath, type PageTarget } from "./page-target";
import { SITE_NAME } from "./page-meta";
import { readPageMeta } from "./read-page-meta";

/** The size of a link preview image that the large-card layouts of the networks and chat apps ask for. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/**
 * The head of a page: its title and description, the canonical link and the preview image, for the Open Graph and the
 * `summary_large_image` card. Relative paths resolve against `metadataBase`, the address of this deployment.
 */
export async function pageMetadata(target: PageTarget): Promise<Metadata> {
  const config = getConfig();
  const { title, heading, description, figure } = await readPageMeta(target, config);
  const path = canonicalPath(target);
  const images = [
    { url: ogImagePath(target), ...OG_IMAGE_SIZE, alt: figure === null ? heading : `${heading}. ${figure}` },
  ];
  return {
    metadataBase: new URL(config.publicAppUrl),
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, type: "website", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
