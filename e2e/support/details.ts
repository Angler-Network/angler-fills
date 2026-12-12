import type { Page } from "@playwright/test";

/** Opens the swap card's Details: every row of the cost, the pool, the quote and their sources sit under it. */
export async function openDetails(page: Page): Promise<void> {
  const details = page.locator("details").filter({ has: page.getByText("Details", { exact: true }) });
  await details.waitFor();
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await details.locator("summary").click();
  }
}
