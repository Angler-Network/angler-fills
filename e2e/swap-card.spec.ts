import { expect, test, type Page } from "@playwright/test";
import { BPS, Dec, rateText, usdText } from "./support/decimal";
import { openDetails } from "./support/details";
import { fakeQuotes, quoteAtCost } from "./support/jupiter";
import { openSourceChip } from "./support/source-chip";
import { installMockWallet, MOCK_WALLET_NAME, SIGN_TRANSACTION } from "./support/mock-wallet";
import { mainPoolReserveUsd, JUP_MINT, recordedAtText, recordedPrices, SOL_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const COST_BPS = 80;
const AMOUNT_SOL = "1";
const THIN_POOL_AMOUNT_SOL = "5000";
const LOW_COST_BPS = 10;
const LAMPORTS_PER_SOL = 1_000_000_000;
const JUP_UNITS = 1_000_000;
const BASE_FEE_LAMPORTS = 5000;

const valueOf = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator("xpath=following-sibling::span");

test("the pre-trade panel shows the cost of the recorded pair, the trade's share of the pool and the Am I late gauge", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  // The numbers are redone here from the recorded prices and the quote the page was given.
  const prices = recordedPrices([JUP_MINT, SOL_MINT]);
  const solPrice = prices[SOL_MINT] ?? "";
  const quote = quoteAtCost({ inputMint: SOL_MINT, outputMint: JUP_MINT, amount: String(LAMPORTS_PER_SOL) }, COST_BPS);
  const pay = new Dec(AMOUNT_SOL).times(solPrice);
  const receive = new Dec(String(quote["outAmount"])).div(JUP_UNITS).times(prices[JUP_MINT] ?? "");
  const priceCost = pay.minus(receive);
  const fee = new Dec(BASE_FEE_LAMPORTS).div(LAMPORTS_PER_SOL).times(solPrice);
  const total = priceCost.plus(fee);
  const totalBps = total.div(pay).times(BPS);
  const poolShare = pay.div(mainPoolReserveUsd(JUP_MINT)).times(100);

  const strip = page.getByRole("region", { name: "Cost estimate" });
  await expect(strip).toContainText(`${usdText(total)} ${rateText(totalBps)}`);
  await openDetails(page);
  await expect(valueOf(page, "You pay (SOL at its pool price)")).toHaveText(usdText(pay));
  await expect(valueOf(page, "You receive (JUP at its pool price)")).toHaveText(usdText(receive));
  await expect(valueOf(page, "Price cost against the pool prices (pay minus receive)")).toHaveText(usdText(priceCost));
  await expect(valueOf(page, "Network fee, estimate (base fee only)")).toHaveText(usdText(fee));
  await expect(valueOf(page, "Total expected cost")).toHaveText(`${usdText(total)} (${rateText(totalBps)})`);
  await expect(valueOf(page, "This trade, as a share of the pool")).toHaveText(
    `${poolShare.toSignificantDigits(3, Dec.ROUND_DOWN).toFixed()}%`,
  );

  await expect(valueOf(page, "Newest news on JUP, read by Angler")).toContainText(/\(recorded\)$/);
  await expect(valueOf(page, "Median share of the move already done at this age")).toHaveText(/^\d+(\.\d+)?%$/);
  await expect(valueOf(page, "Past items it comes from")).toHaveText(/^\d+ items on \d+ tokens?$/);
  await savePageScreenshot(page, "swap-card");
});

test("the swap button is disabled in demo mode and says why, even with a quote", async ({ page }) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);
  await expect(page.getByRole("region", { name: "Cost estimate" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Swap", exact: true })).toBeDisabled();
  await expect(page.getByText(/^Swapping is disabled in demo mode\./)).toBeVisible();
});

// The same card on a phone and on a desktop.
test("the quote says it is Jupiter's, when it was read, how long it stays valid and its state", async ({ page }) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await openDetails(page);
  const quote = page.getByRole("region", { name: "Jupiter quote" });
  await expect(quote.getByRole("heading", { name: "Jupiter quote" })).toBeVisible();
  await expect(quote.getByText(/^Fresh, \d+ seconds? left$/)).toBeVisible();
  await expect(quote.getByText("You receive (estimate)")).toBeVisible();
  const source = await openSourceChip(quote, "Quote");
  expect(source).toMatch(/Jupiter · swap API \/quote[\s\S]*read \d\d:\d\d:\d\d UTC \(\d+s ago\)[\s\S]*valid for 30 s/);
});

test("every section of the pre-trade panel says its source and the time it was read, and the checks are badged", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await openDetails(page);
  const panel = page.getByRole("region", { name: "Swap" });
  const recorded = `Recorded ${recordedAtText()}`;
  await expect(
    panel.getByText(
      /^Source: amounts from the Jupiter quote; prices from Coingecko, each token in its default pool: SOL in .+; JUP in /,
    ),
  ).toContainText(recorded);
  await expect(panel.getByText(/^Source: Coingecko pool /)).toContainText(recorded);
  // The gauge's time is the end of the news window it was recorded for, not the time of the recording.
  await expect(panel.getByText(/^Source: Angler news and Coingecko minute candles/)).toContainText(
    /Recorded \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d:\d\d UTC\.$/,
  );

  const checks = panel.getByLabel("Pre-trade checks");
  await expect(checks.getByText("Cost known", { exact: true })).toBeVisible();
  await expect(checks.getByText(/^(Pool not thin|Thin pool)$/)).toBeVisible();
});

test("without a wallet the card shows no past-cost line and no filler for it", async ({ page }) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await expect(page.getByRole("region", { name: "Cost estimate" })).toBeVisible();
  await openDetails(page);
  await expect(page.getByText(/Your (last \d+ swaps|swap) of JUP cost/)).toHaveCount(0);
  await expect(page.getByText(/Connect a wallet to see/)).toHaveCount(0);
});

test("a wallet with no report in demo mode is told so in words, and no report is requested", async ({ page }) => {
  const reportRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/report/")) reportRequests.push(request.url());
  });
  await installMockWallet(page, { features: [SIGN_TRANSACTION], cancelFirst: 0 });
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: MOCK_WALLET_NAME }).click();
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await openDetails(page);
  await expect(page.getByText(/^Demo mode has no report for this wallet\./)).toBeVisible();
  await expect(page.getByRole("link", { name: "the demo wallet report" })).toHaveAttribute("href", "/report");
  await expect(page.getByText("no_demo_data")).toHaveCount(0);
  expect(reportRequests).toEqual([]);
  await savePageScreenshot(page, "swap-card-demo-no-report");
});

test("while the quote loads the card shows a placeholder for the cost block, and the real block replaces it", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await fakeQuotes(page, COST_BPS);
  await page.route("**/api/swap/quote?**", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  const placeholder = page.getByRole("status", { name: "Reading the cost of this trade" });
  await expect(placeholder).toBeVisible();
  await expect(page.getByText("Getting a quote from Jupiter…")).toBeVisible();
  await expect(page.getByRole("region", { name: "Cost estimate" })).toHaveCount(0);
  await savePageScreenshot(page, "swap-card-loading");

  release();
  await expect(page.getByRole("region", { name: "Cost estimate" })).toBeVisible();
  await expect(placeholder).toHaveCount(0);
});

test("a fill better than the pool price says the pool price is a recording, and the source line gives the age of each pool price", async ({
  page,
}) => {
  await fakeQuotes(page, -70);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await openDetails(page);
  const notice = page.getByText(/above the pool price of JUP used here/);
  await expect(notice).toContainText("The pool price is a recording and the Jupiter quote is live");
  await expect(notice).not.toContainText("up to a minute");
  await expect(
    page.getByText(
      /JUP in JUP \/ SOL \([A-Za-z0-9 .()-]+, newest 1m candle \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d UTC, \d+ min before the read\)/,
    ),
  ).toBeVisible();
});

test("a trade that is a large share of a thin pool turns the cost strip and the button red and names the cost", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(THIN_POOL_AMOUNT_SOL);

  const strip = page.getByRole("region", { name: "Cost estimate" });
  await expect(strip).toContainText("High cost");
  await expect(strip).toContainText(/Thin pool: this trade is [\d.]+% of it/);
  await expect(strip).toHaveClass(/border-app-danger/);
  const button = page.getByRole("button", { name: /^Swap anyway: costs \$[\d,.]+$/ });
  await expect(button).toHaveClass(/border-app-danger/);
});

test("a cheap trade in a deep pool shows a low-cost strip and the plain button", async ({ page }) => {
  await fakeQuotes(page, LOW_COST_BPS);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await expect(page.getByRole("region", { name: "Cost estimate" })).toContainText("Low cost");
  await expect(page.getByRole("button", { name: "Swap", exact: true })).toHaveClass(/bg-app-accent/);
});
