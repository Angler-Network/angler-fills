import type { ExampleResult } from "@/lib/coingecko/manifest";
import type { Pool } from "@/lib/coingecko/pool";
import { walletWindow } from "@/lib/coingecko/report-requests";
import type { AppConfig } from "@/lib/config";
import { buildWalletReport } from "@/lib/report/ingest/build-report";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { BOT_MAX_PAGES, EXAMPLE_MIN_PRICED_SHARE } from "./criteria";
import { parseDecimal } from "@/lib/money";
import { highFrequencyPickedBy, majorsPickedBy } from "./picked-by";
import { readWalletPages, samplePoolTrades } from "./pick";
import type { Recorder } from "./recorder";
import { isHighFrequency, isMajorsTrader, rankBusiest, rankRegulars } from "./wallet";

export const MEMECOIN_SELLER = "Memecoin seller";
export const MAJORS_SWING_TRADER = "Majors swing trader";
export const HIGH_FREQUENCY_BOT = "High-frequency bot";

type Picked = { label: string; address: string; pickedBy: string };

/** What a card shows: the totals of the report, as the app computed them from the wallet's trades and the market prices. */
export function exampleResult(picked: Picked, report: WalletReport, recordedAt: Date): ExampleResult {
  const { overall, swapsWithoutNetworkFee } = report.totals;
  return {
    label: picked.label,
    address: picked.address,
    pickedBy: picked.pickedBy,
    recordedAt: recordedAt.toISOString(),
    window: report.window,
    swaps: report.counts.swaps,
    pricedSwaps: overall.swaps,
    valueIn: overall.valueIn,
    totalCost: overall.totalCost,
    costBps: overall.costBps,
    swapsWithoutNetworkFee,
    swapsWithNews: report.latency.status === "ready" ? report.latency.totals.swapsWithNews : null,
  };
}

/** Whether a report prices enough of its swaps to be shown as an example (`EXAMPLE_MIN_PRICED_SHARE`). */
export function pricesEnough(result: Pick<ExampleResult, "swaps" | "pricedSwaps">): boolean {
  return result.swaps > 0 && parseDecimal(String(result.pricedSwaps)).div(result.swaps).gte(EXAMPLE_MIN_PRICED_SHARE);
}

/** The first candidate whose pages fit `fits`. The pages of each candidate are read once. */
async function firstFit(
  recorder: Recorder,
  config: AppConfig,
  candidates: readonly string[],
  maxPages: number,
  fits: (read: Awaited<ReturnType<typeof readWalletPages>>) => boolean,
  now: Date,
): Promise<{ address: string; checked: number; swaps: number } | null> {
  const window = walletWindow(now);
  let checked = 0;
  for (const address of candidates) {
    checked += 1;
    const read = await readWalletPages(recorder, config, address, window, false, maxPages);
    if (fits(read)) return { address, checked, swaps: read.trades.length };
  }
  return null;
}

/**
 * The example wallets of the report page, each with the result of its report read now: the demo wallet as the memecoin
 * seller, a majors swing trader and a high-frequency wallet picked from the trades of the sampled pools by the rules in
 * criteria.ts. A profile no candidate fits, or whose report prices too few of its swaps, is left out and said so.
 */
export async function recordExamples(
  recorder: Recorder,
  config: AppConfig,
  pools: Pool[],
  demo: { address: string; pickedBy: string } | null,
  now: Date,
): Promise<ExampleResult[]> {
  const { samples, poolLiquidity } = await samplePoolTrades(recorder, config, pools);
  const picks: Picked[] = demo === null ? [] : [{ label: MEMECOIN_SELLER, ...demo }];

  const majors = await firstFit(
    recorder,
    config,
    rankRegulars(samples),
    BOT_MAX_PAGES,
    (read) => isMajorsTrader(read.trades, poolLiquidity, read.complete),
    now,
  );
  if (majors === null) console.log(`No candidate fits the ${MAJORS_SWING_TRADER} rules: left out.`);
  else picks.push({ label: MAJORS_SWING_TRADER, address: majors.address, pickedBy: majorsPickedBy(majors.checked) });

  const maxTrades = config.report.maxTrades;
  const bot = await firstFit(
    recorder,
    config,
    rankBusiest(samples),
    BOT_MAX_PAGES,
    (read) => isHighFrequency(read.trades.length, maxTrades),
    now,
  );
  if (bot === null) console.log(`No candidate fits the ${HIGH_FREQUENCY_BOT} rules: left out.`);
  else {
    picks.push({
      label: HIGH_FREQUENCY_BOT,
      address: bot.address,
      pickedBy: highFrequencyPickedBy(bot.checked, bot.swaps, maxTrades),
    });
  }

  const results: ExampleResult[] = [];
  for (const picked of picks) {
    console.log(`Reading the report of ${picked.label} (${picked.address})`);
    const result = exampleResult(picked, await buildWalletReport(picked.address, config, now), now);
    if (pricesEnough(result)) results.push(result);
    else {
      console.log(
        `${picked.label}: ${result.pricedSwaps} of ${result.swaps} swaps priced, under ${EXAMPLE_MIN_PRICED_SHARE} of them: left out.`,
      );
    }
  }
  return results;
}
