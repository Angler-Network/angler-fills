import type { LabelledAddress } from "@/lib/address-list";
import type { ExampleResult } from "@/lib/coingecko/manifest";
import { formatCount, formatRate, formatUsd } from "@/lib/format";
import { shortAddress } from "@/lib/solana/tokens";

export type ExampleCard = {
  address: string;
  /** What the settings call the wallet, or its shortened address. */
  name: string;
  result: ExampleResult | null;
};

/** The cards of the report page: each configured wallet with the result the recorder read for it, if it read one. */
export function exampleCards(wallets: readonly LabelledAddress[], results: readonly ExampleResult[]): ExampleCard[] {
  return wallets.map(({ label, address }) => ({
    address,
    name: label ?? shortAddress(address),
    result: results.find((result) => result.address === address) ?? null,
  }));
}

/** "$151.05 on 30 swaps": what the wallet paid, over how many swaps. */
export function exampleResultText(result: ExampleResult): string {
  return `${formatUsd(result.totalCost)} on ${formatCount(result.swaps, "swap")}`;
}

/** The rate and what it is a rate of, with what is not in it: swaps without a price, and priced swaps without their fee. */
export function exampleBasisText(result: ExampleResult): string {
  const base = `${formatRate(result.costBps)} of ${formatUsd(result.valueIn)} sold`;
  const notPriced = result.swaps - result.pricedSwaps;
  const left = [
    notPriced > 0 ? `${formatCount(notPriced, "swap")} not priced` : null,
    result.swapsWithoutNetworkFee > 0 ? `${formatCount(result.swapsWithoutNetworkFee, "fee")} not read` : null,
  ].filter((part) => part !== null);
  return left.length === 0 ? base : `${base}; ${left.join(", ")}`;
}

/** The example, other than the wallet being read, whose swaps came within the news window of a headline: where the news section sends a wallet with none. */
export function newsExample(
  cards: readonly ExampleCard[],
  wallet: string,
): Pick<ExampleCard, "address" | "name"> | null {
  const found = cards.find((card) => card.address !== wallet && (card.result?.swapsWithNews ?? 0) > 0);
  return found === undefined ? null : { address: found.address, name: found.name };
}
