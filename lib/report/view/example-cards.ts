import type { LabelledAddress } from "@/lib/config/address-list";
import type { ExampleResult } from "@/lib/coingecko/recording/manifest";
import { formatCount, formatRate, formatUsd } from "@/lib/shared/format";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { shortAddress } from "@/lib/solana/tokens";
import { formatUtcIso } from "../../shared/format-time";

/** What a card shows of a report: its totals, as the app computed them from the wallet's trades and the market prices. */
export type ExampleFigures = Pick<
  ExampleResult,
  "swaps" | "pricedSwaps" | "valueIn" | "totalCost" | "costBps" | "swapsWithoutNetworkFee" | "swapsWithNews"
>;

/**
 * The figures of a card and where they come from: `built`, a report this server built and still keeps (`at` is its
 * newest read), or `recorded`, the result the fixture recorder read (`at` is the recording time). ISO times.
 */
export type ExampleCardResult = ExampleFigures & { origin: "built" | "recorded"; at: string };

export type ExampleCard = {
  address: string;
  /** What the settings call the wallet, or its shortened address. */
  name: string;
  result: ExampleCardResult | null;
};

export function reportFigures(report: WalletReport): ExampleFigures {
  const { overall, swapsWithoutNetworkFee } = report.totals;
  return {
    swaps: report.counts.swaps,
    pricedSwaps: overall.swaps,
    valueIn: overall.valueIn,
    totalCost: overall.totalCost,
    costBps: overall.costBps,
    swapsWithoutNetworkFee,
    swapsWithNews: report.latency.status === "ready" ? report.latency.totals.swapsWithNews : null,
  };
}

function cardResult(
  address: string,
  recorded: readonly ExampleResult[],
  built: ReadonlyMap<string, WalletReport>,
): ExampleCardResult | null {
  const report = built.get(address);
  if (report !== undefined) return { ...reportFigures(report), origin: "built", at: report.dataAsOf };
  const result = recorded.find((entry) => entry.address === address);
  return result === undefined ? null : { ...result, origin: "recorded", at: result.recordedAt };
}

/**
 * The cards of the report page: each configured wallet with the report this server last built for it, while it keeps
 * one, else the result the recorder read for it, if it read one.
 */
export function exampleCards(
  wallets: readonly LabelledAddress[],
  recorded: readonly ExampleResult[],
  built: ReadonlyMap<string, WalletReport>,
): ExampleCard[] {
  return wallets.map(({ label, address }) => ({
    address,
    name: label ?? shortAddress(address),
    result: cardResult(address, recorded, built),
  }));
}

/** "Recorded example 12 Dec 2026, 06:32 UTC" or "Last built 13 Dec 2026, 10:05 UTC": which figures the card shows, and when. */
export function exampleTimeText(result: Pick<ExampleCardResult, "origin" | "at">): string {
  return `${result.origin === "built" ? "Last built" : "Recorded example"} ${formatUtcIso(result.at)}`;
}

/** "$151.05 on 30 swaps": what the wallet paid, over how many swaps. */
export function exampleResultText(result: ExampleFigures): string {
  return `${formatUsd(result.totalCost)} on ${formatCount(result.swaps, "swap")}`;
}

/** The rate and what it is a rate of, with what is not in it: swaps without a price, and priced swaps without their fee. */
export function exampleBasisText(result: ExampleFigures): string {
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
