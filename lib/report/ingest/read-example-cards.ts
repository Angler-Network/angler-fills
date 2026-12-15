import "server-only";
import type { LabelledAddress } from "@/lib/config/address-list";
import { readExampleResults } from "@/lib/coingecko/recording/manifest";
import { type ExampleCard, exampleCards } from "@/lib/report/view/example-cards";
import { peekCachedReport } from "./cache/report-cache";
import type { WalletReport } from "../schema/report-schema";

/** The example wallets' cards: a report this server still keeps wins over the recorded result. It starts no build. */
export async function readExampleCards(wallets: readonly LabelledAddress[]): Promise<ExampleCard[]> {
  const [recorded, kept] = await Promise.all([
    readExampleResults(),
    Promise.all(wallets.map(async ({ address }) => [address, await peekCachedReport(address)] as const)),
  ]);
  const built = new Map<string, WalletReport>();
  for (const [address, report] of kept) if (report !== undefined) built.set(address, report);
  return exampleCards(wallets, recorded, built);
}
