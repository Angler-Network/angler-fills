import { expect, test } from "@playwright/test";
import { savePageScreenshot } from "./support/screenshot";

test("a token in the link that is no mint address is said, not replaced by the default token", async ({ page }) => {
  await page.goto("/?token=abc");
  await expect(page.locator("p[role=alert]")).toHaveText(
    "This address is not a token mint, so there is nothing to swap.",
  );
  await expect(page.getByLabel("Search a token or pool")).toBeVisible();
  await savePageScreenshot(page, "spot-bad-token");

  await page.getByRole("button", { name: "Open the default pair" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("region", { name: "Price chart" })).toBeVisible();
});

test("a report link that is no Solana address says so, with a 404", async ({ page }) => {
  const response = await page.goto("/report/notanaddress");
  expect(response?.status()).toBe(404);
  await expect(page.locator("p[role=alert]")).toContainText("This is not a Solana address.");
});

test("a backtest that cannot reach the server says there is no connection", async ({ page }) => {
  await page.route("**/api/headline/backtest*", (route) => route.abort("connectionrefused"));
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(page.getByText("No connection. Try again.")).toBeVisible();
  await expect(page.getByText("Failed to fetch")).toHaveCount(0);
});
