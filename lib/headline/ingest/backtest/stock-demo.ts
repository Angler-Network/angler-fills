import { readRecordedBacktestTokens } from "@/lib/coingecko/recording/manifest";
import type { AppConfig } from "@/lib/config/config";
import { stockOfMint } from "@/lib/headline/stocks";
import { HeadlineDataError } from "../data-error";

/**
 * Demo mode has recorded no news for a tokenized stock, and the pool data it would test on is not recorded either, so
 * the read would fail with a miss. Said first and plainly instead: the news of a stock is read in live mode only.
 */
export async function demoStockUnrecorded(token: string, config: AppConfig): Promise<void> {
  const stock = stockOfMint(config.headline.tokenizedStocks, token);
  if (!config.demoMode || stock === undefined) return;
  if ((await readRecordedBacktestTokens()).some(({ address }) => address === token)) return;
  throw new HeadlineDataError(
    "no_news",
    `${stock.company} is a tokenized stock: its news is read through the company in live mode only. The demo recorded none, so there is nothing to test here.`,
  );
}
