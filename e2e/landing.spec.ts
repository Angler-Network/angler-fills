import { expect, test } from "@playwright/test";
import { USDC_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

test("the landing page says what the product is, with the finding number and its button above the fold, and the three ways in", async ({
  page,
}) => {
  await page.goto("/");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText(/Trade the headline\.\s*Keep the move\./);
  const finding = page.getByRole("region", { name: "Finding" });
  await expect(finding).toContainText(/Median move after a JUP headline/);
  await expect(finding).toContainText(/n = \d+ headlines? with a price/);
  await expect(finding.getByRole("link", { name: "Run this backtest" })).toBeVisible();
  await expect(finding.getByRole("link", { name: "CoinGecko" })).toBeVisible();
  for (const action of ["Backtest a news rule", "Swap with the cost shown first", "Audit a wallet"]) {
    const card = page.getByRole("link", { name: new RegExp(action) });
    await expect(card).toBeVisible();
    // Each card carries one figure and where and when it was read.
    await expect(card).toContainText(/data, (read|recorded) \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d UTC/);
  }
  await expect(page.getByRole("link", { name: /Audit a wallet/ })).toContainText(
    /paid \$[\d,.]+ on \d+ swaps?, [\d.]+% \([\d.]+ bps\) in \d+ days/,
  );
  const viewport = page.viewportSize();
  const heading = await h1.boundingBox();
  const number = await finding.locator("p", { hasText: /bps/ }).first().boundingBox();
  const run = await finding.getByRole("link", { name: "Run this backtest" }).boundingBox();
  for (const box of [heading, number, run]) {
    expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport?.height ?? 0);
  }
  await savePageScreenshot(page, "landing");
});

test("a link made before the swap screen moved still opens it, with its token", async ({ page }) => {
  await page.goto(`/?token=${USDC_MINT}`);
  await expect(page).toHaveURL(new RegExp(`/swap\\?token=${USDC_MINT}$`));
  await expect(page.getByRole("heading", { name: "Swap", level: 1 })).toBeVisible();
});

test("each way in opens its screen", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Swap with the cost shown first/ }).click();
  await expect(page).toHaveURL(/\/swap$/);
  await page.goto("/");
  await page.getByRole("link", { name: /Audit a wallet/ }).click();
  await expect(page).toHaveURL(/\/report\/\w+$/);
});
