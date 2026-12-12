import type { Locator, Page } from "@playwright/test";

/** The trade table of the backtest result. */
export function tradeTable(page: Page): Locator {
  return page.getByRole("table", { name: "Trades, by the time Angler read the news" });
}

/** The one-line rows of the trade table, without the detail rows they open. */
export function tradeLines(page: Page): Locator {
  return tradeTable(page).locator("tbody > tr:not([id])");
}

/** Opens the line at `index` by a click on it, as a reader does, and answers the detail row it opened. */
export async function openTrade(page: Page, index = 0): Promise<Locator> {
  await tradeLines(page).nth(index).click();
  return tradeTable(page).locator("tbody > tr[id^='trade-detail-']").first();
}
