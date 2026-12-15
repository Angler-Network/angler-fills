import { expect, test } from "@playwright/test";
import { savePageScreenshot } from "../support/screenshot";
import { recordedWallet } from "../support/recorded";

test("a token in the link that is no mint address is said, not replaced by the default token", async ({ page }) => {
  await page.goto("/swap?token=abc");
  await expect(page.locator("p[role=alert]")).toHaveText(
    "This address is not a token mint, so there is nothing to swap.",
  );
  await expect(page.getByLabel("Search a token or pool")).toBeVisible();
  await savePageScreenshot(page, "spot-bad-token");

  await page.getByRole("button", { name: "Open the default pair" }).click();
  await expect(page).toHaveURL(/\/swap$/);
  await expect(page.getByRole("region", { name: "Price chart" })).toBeVisible();
});

test("a report link that is no Solana address says so, with a 404", async ({ page }) => {
  const response = await page.goto("/report/notanaddress");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("alert").filter({ hasText: "Not a wallet address" })).toContainText(
    "This is not a Solana address.",
  );
});

test("a backtest that cannot reach the server says there is no connection", async ({ page }) => {
  await page.route("**/api/headline/backtest*", (route) => route.abort("connectionrefused"));
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(page.getByText("No connection. Try again.")).toBeVisible();
  await expect(page.getByText("Failed to fetch")).toHaveCount(0);
});

test("a report that fails keeps its frame, says why and loads on a retry", async ({ page }) => {
  const wallet = recordedWallet().address;
  let failing = true;
  await page.route(`**/api/report/${wallet}`, (route) =>
    failing
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: "upstream_failed",
            message: "Coingecko did not answer. Try again in a moment.",
          }),
        })
      : route.continue(),
  );
  await page.goto(`/report/${wallet}`);
  await expect(page.getByRole("heading", { name: "Execution report" })).toBeVisible();
  await expect(page.getByText(wallet)).toBeVisible();
  await expect(page.getByText("Demo: recorded")).toBeVisible();
  await expect(page.getByText("The report could not be loaded")).toBeVisible();
  await expect(page.getByText("Coingecko did not answer. Try again in a moment.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to the report page" })).toHaveAttribute("href", "/report");
  await savePageScreenshot(page, "report-error");

  failing = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: /^This wallet (paid|beat)/ })).toBeVisible();
});

test("a report that is still loading names the wallet it reads, in the frame the report fills", async ({ page }) => {
  const wallet = recordedWallet().address;
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/api/report/${wallet}`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/report/${wallet}`);
  await expect(page.getByRole("heading", { name: "Execution report" })).toBeVisible();
  await expect(page.getByText(wallet)).toBeVisible();
  await expect(page.getByText("Demo: recorded")).toBeVisible();
  // The server has no build of the wallet yet (the request is held), so it names no step as running.
  await expect(page.getByRole("status")).toContainText("Waiting for the server to start the report.");
  await expect(page.getByRole("list", { name: "Steps of the report" }).getByRole("listitem")).toHaveCount(4);
  await savePageScreenshot(page, "report-loading");

  release();
  await expect(page.getByRole("heading", { name: /^This wallet (paid|beat)/ })).toBeVisible();
});

test("a report that is loading shows the steps the server says it took, with their counts", async ({ page }) => {
  const wallet = recordedWallet().address;
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/api/report/${wallet}`, async (route) => {
    await held;
    await route.continue();
  });
  await page.route(`**/api/report-progress/${wallet}`, (route) =>
    route.fulfill({
      json: { step: "market", tradesRead: 30, feesRead: 25, feesTotal: 25, swapsPriced: 12 },
    }),
  );
  await page.goto(`/report/${wallet}`);
  const steps = page.getByRole("list", { name: "Steps of the report" });
  await expect(page.getByRole("status")).toHaveText("Pricing each swap against the market: 12 of 30 swaps");
  await expect(steps.getByRole("listitem").nth(0)).toContainText("30 swaps read (done)");
  await expect(steps.getByRole("listitem").nth(1)).toContainText("25 of 25 transactions (done)");
  await expect(steps.getByRole("listitem").nth(2)).toContainText("(in progress)");
  await expect(steps.getByRole("listitem").nth(3)).toContainText("(not started)");
  await savePageScreenshot(page, "report-loading-steps");

  release();
  await expect(steps).toBeHidden();
});
