import type { MetadataRoute } from "next";
import { getConfig } from "@/lib/config/config";
import { exampleWallet, siteOrigin } from "@/lib/seo/api-docs/read-docs";

export const dynamic = "force-dynamic";

const PAGES = ["/", "/headline", "/swap", "/report"] as const;

/** The pages, and the example reports: a wallet's report is worth indexing when the deployment names the wallet. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = getConfig();
  const origin = siteOrigin(config);
  const wallets = new Set([...config.report.exampleWallets.map(({ address }) => address), await exampleWallet(config)]);
  const reports = [...wallets].filter((wallet) => wallet !== null).map((wallet) => `/report/${wallet}`);
  return [...PAGES, ...reports].map((path) => ({ url: `${origin}${path === "/" ? "" : path}` }));
}
