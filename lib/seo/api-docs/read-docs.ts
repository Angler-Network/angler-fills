import "server-only";
import { readDemoWallet, readRecordedTokens } from "@/lib/coingecko/recording/manifest";
import { type AppConfig } from "@/lib/config/config";
import { apiRouteDocs } from "./api-docs";
import type { ApiRouteDoc } from "./api-docs-types";

/** The address of this deployment, without a trailing slash: the base of every link the documents give. */
export function siteOrigin(config: AppConfig): string {
  return new URL(config.publicAppUrl).origin;
}

/** The example wallet of the documents: the first example wallet of the deployment, or in demo mode the recorded wallet. */
export async function exampleWallet(config: AppConfig): Promise<string | null> {
  return config.report.exampleWallets[0]?.address ?? (await readDemoWallet(config));
}

/** The read routes with example requests made of this deployment's defaults. */
export async function readApiRoutes(config: AppConfig): Promise<ApiRouteDoc[]> {
  const { defaults } = config.headline;
  const recorded = (await readRecordedTokens()).find(({ address }) => address === config.defaultTokenMint);
  return apiRouteDocs({
    token: config.defaultTokenMint,
    solMint: config.solMint,
    searchText: recorded?.symbol ?? config.defaultTokenMint,
    wallet: await exampleWallet(config),
    rule: {
      minImportance: defaults.minImportance,
      sizeUsd: defaults.sizeUsd,
      holdingMinutes: defaults.holdingMinutes,
      maxCostBps: defaults.maxCostBps,
    },
  });
}
