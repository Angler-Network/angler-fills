import { expect, test } from "@playwright/test";
import { recordedWallet } from "../support/recorded";
import { savePageScreenshot } from "../support/screenshot";

const WAIT_SECONDS = 3;

test("a report refused with a 429 counts down and asks again once, then shows the report", async ({ page }) => {
  const wallet = recordedWallet();
  let asked = 0;
  await page.route("**/api/report/*", (route) => {
    asked += 1;
    if (asked > 1) return route.continue();
    return route.fulfill({
      status: 429,
      headers: { "retry-after": String(WAIT_SECONDS) },
      json: { error: "rate_limited", message: "Too many requests. Try again in a moment." },
    });
  });
  await page.goto(`/report/${wallet.address}`);
  await expect(page.getByText(/^The page tries again in [1-3] s\.$/)).toBeVisible();
  await savePageScreenshot(page, "report-429-countdown");
  await expect(page.getByRole("region", { name: /^This wallet (paid|beat)/ })).toBeVisible({ timeout: 15_000 });
  expect(asked).toBe(2);
});
