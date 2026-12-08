import { expect, test, type Page } from "@playwright/test";

const BACKTEST_ROUTE = "/api/headline/backtest";
/** Above every recorded news item, whatever the recording holds: the form's largest valid value is 100. */
const ABOVE_EVERY_ITEM = "99";

function waitForBacktest(page: Page) {
  return page.waitForResponse((response) => response.url().includes(BACKTEST_ROUTE));
}

test("Run backtest shows its result in view, says why a rule is empty, and the suggestion gives trades", async ({
  page,
}) => {
  await page.goto("/headline");
  const result = page.getByRole("region", { name: "Backtest result" });
  const run = page.getByRole("button", { name: "Run backtest" });

  await page.getByLabel("Minimum importance").fill(ABOVE_EVERY_ITEM);
  await run.click();

  await expect(result.getByRole("heading", { name: "Backtest result" })).toBeInViewport();
  await expect(result.getByRole("heading", { name: "Backtest result" })).toBeFocused();
  await expect(page.getByText(/^Last run \d\d:\d\d:\d\d UTC$/)).toBeVisible();
  await expect(result.getByRole("status")).toContainText(
    new RegExp(
      `None of the \\d+ news items inside the candle span reaches importance ${ABOVE_EVERY_ITEM}\\. ` +
        "The highest is \\d+(\\.\\d+)?\\. A minimum of \\d+ gives \\d+ trades?\\.",
    ),
  );
  await expect(result.locator("tbody tr")).toHaveCount(0);

  const heading = result.getByRole("heading", { name: "Backtest result" });
  const rows = result.locator("tbody tr");

  // The suggestion was computed for the rule of the shown result: an edit made since does not change what it runs.
  const size = page.getByLabel("Size (USD)");
  const shownSize = await size.inputValue();
  await size.fill("5");

  // The click empties the result at once, so rows that show after the response belong to the new run.
  const [suggested] = await Promise.all([
    waitForBacktest(page),
    result.getByRole("button", { name: /^Use \d+$/ }).click(),
  ]);
  expect(new URL(suggested.url()).searchParams.get("sizeUsd")).toBe(shownSize);
  await expect(rows.first()).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();

  const [rerun] = await Promise.all([waitForBacktest(page), run.click()]);
  expect(rerun.url()).toContain(BACKTEST_ROUTE);
  await expect(rows.first()).toBeVisible();
  await expect(heading).toBeFocused();
});
