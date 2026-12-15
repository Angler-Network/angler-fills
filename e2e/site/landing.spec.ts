import { expect, test } from "@playwright/test";
import { USDC_MINT } from "../support/recorded";
import { savePageScreenshot } from "../support/screenshot";

test("the landing page says what the product is, with its button above the fold, the featured rule, the three ways in and the tokens", async ({
  page,
}) => {
  await page.goto("/");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText(/Trade the headline\.\s*Keep the move\./);
  const heroRun = page.getByRole("link", { name: "Run the backtest" });
  // The card names its rule, and both buttons open exactly that rule.
  const featured = page.getByRole("region", { name: "Featured rule" });
  const cardRun = featured.getByRole("link", { name: "Run this backtest" });
  const viewport = page.viewportSize();
  for (const box of [await h1.boundingBox(), await heroRun.boundingBox(), await cardRun.boundingBox()]) {
    expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport?.height ?? 0);
  }

  await expect(featured).toContainText(/JUP headlines of importance \d+ or more · hold \d+ min · \$[\d,]+ a trade/);
  await expect(featured).toContainText(
    /Without it, the \d+ blocked trades? on JUP headlines would have netted −\$[\d,.]+ after fees \(\d+ of \d+ gained\)\./,
  );
  await expect(featured).toContainText(/\d+ headlines? · median move [+−]?\d+\.\d\d% \([+−]?[\d.]+ bps\) in \d+ min/);
  await expect(featured).toContainText(
    /Round trip at \$[\d,]+ today: .+, (quoted \d\d:\d\d UTC|pool model estimate)\. Historical headline returns, tested against current execution quotes\. No trades placed\./,
  );
  await expect(featured).toContainText(/Why JUP: no rule the server tests for this page/);
  await expect(featured).toContainText(/n = \d+ headlines? with a price/);
  await expect(featured.getByRole("link", { name: "CoinGecko" })).toBeVisible();
  await expect(cardRun).toHaveAttribute("href", (await heroRun.getAttribute("href")) ?? "");
  await expect(cardRun).toHaveAttribute("href", /^\/headline\?token=\w+&side=buy&minImportance=\d+/);
  // The delay link opens the same rule, on its late-entry card.
  await expect(featured.getByRole("link", { name: /^Test a \d+-minute delay$/ })).toHaveAttribute(
    "href",
    `${(await cardRun.getAttribute("href")) ?? ""}#late-entry`,
  );

  for (const action of ["Backtest a news rule", "Swap with the cost shown first", "Audit a wallet"]) {
    const row = page.getByRole("link", { name: new RegExp(action) });
    await expect(row).toBeVisible();
    // Each row carries one figure and where and when it was read.
    await expect(row).toContainText(/data, (read|recorded) \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d UTC/);
  }
  await expect(page.getByRole("link", { name: /Audit a wallet/ })).toContainText(
    /paid \$[\d,.]+ on \d+ swaps?, [\d.]+% \([\d.]+ bps\) in \d+ days/,
  );

  const tokens = page.getByRole("table", { name: "Tokens with headlines" });
  // The column names its importance threshold: the swap card's news age counts every importance.
  await expect(tokens.getByRole("columnheader", { name: /^Latest headline at importance \d+ or more/ })).toBeVisible();
  const jup = tokens.getByRole("row", { name: /JUP/ });
  await expect(jup).toContainText(/\$[\d.]+/);
  // A glance price, as the tape prints it: at most four significant digits ($0.195), not the six of a detail row.
  await expect(jup.getByRole("cell").nth(1)).toHaveText(/^\$0\.\d{1,4}$/);
  await expect(jup.getByRole("link", { name: /JUP/ })).toHaveAttribute("href", /^\/headline\?token=/);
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
