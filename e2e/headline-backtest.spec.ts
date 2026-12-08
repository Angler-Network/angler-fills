import { expect, test } from "@playwright/test";

const BACKTEST_ROUTE = "/api/headline/backtest";
/** Above every recorded news item, whatever the recording holds: the form's largest valid value is 100. */
const ABOVE_EVERY_ITEM = "99";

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

  await result.getByRole("button", { name: /^Use \d+$/ }).click();

  await expect(result.locator("tbody tr").first()).toBeVisible();
  await expect(result.getByRole("heading", { name: "Backtest result" })).toBeInViewport();

  const [request] = await Promise.all([
    page.waitForRequest((sent) => sent.url().includes(BACKTEST_ROUTE)),
    run.click(),
  ]);
  expect(request.url()).toContain(BACKTEST_ROUTE);
  await expect(result.locator("tbody tr").first()).toBeVisible();
});
