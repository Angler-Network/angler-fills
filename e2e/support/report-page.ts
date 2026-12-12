import type { Page } from "@playwright/test";

/** The totals and the sums by token, venue and day sit behind "Details"; a test that reads them opens it first. */
export async function openDetails(page: Page) {
  await page.getByText("Details", { exact: true }).click();
}

/** The list of swaps, one line for each transaction. */
export const swapLines = (page: Page) =>
  page.getByRole("table", { name: "Swaps", exact: true }).locator("tbody > tr:has(th button[aria-expanded])");
