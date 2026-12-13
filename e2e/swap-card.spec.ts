import { expect, test, type Page } from "@playwright/test";
import { BPS, Dec, rateText, usdText } from "./support/decimal";
import { openDetails } from "./support/details";
import { fakeQuotes, isReferenceQuote } from "./support/jupiter";
import { openSourceChip } from "./support/source-chip";
import { installMockWallet, MOCK_WALLET_NAME, SIGN_TRANSACTION } from "./support/mock-wallet";
import { mainPoolReserveUsd, JUP_MINT, recordedAtText, recordedPrices, SOL_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const COST_BPS = 80;
/** The price impact of the size quote against its reference: the cost the card measures, 80 bps. */
const COST_IMPACT = "0.008";
const LOW_COST_IMPACT = "0.001";
/** A size quote at a better rate than its reference: a route that splits a large swap well. */
const BETTER_IMPACT = "-0.007";
const AMOUNT_SOL = "1";
const THIN_POOL_AMOUNT_SOL = "5000";
const GROUPED_AMOUNT_SOL = "10";
const LAMPORTS_PER_SOL = 1_000_000_000;
const BASE_FEE_LAMPORTS = 5000;

const valueOf = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator("xpath=following-sibling::span");

test("the pre-trade panel shows the cost of the recorded pair, the trade's share of the pool and the Am I late gauge", async ({
  page,
}) => {
  const answered = await fakeQuotes(page, COST_BPS, COST_IMPACT);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  // The numbers are redone here from the two quotes the page was given: the size quote and the reference quote.
  const strip = page.getByRole("region", { name: "Cost estimate" });
  await expect(strip).toBeVisible();
  const size = answered.find(({ pair }) => pair.amount === String(LAMPORTS_PER_SOL))?.quote ?? {};
  const reference = answered.findLast(({ pair }) => isReferenceQuote(pair))?.quote ?? {};
  const rate = (quote: Record<string, unknown>) => new Dec(String(quote["outAmount"])).div(String(quote["inAmount"]));
  const share = Dec.max(new Dec(1).minus(rate(size).div(rate(reference))), 0);
  const solPrice = recordedPrices([SOL_MINT])[SOL_MINT] ?? "";
  const pay = new Dec(AMOUNT_SOL).times(solPrice);
  const sizeCost = pay.times(share);
  const fee = new Dec(BASE_FEE_LAMPORTS).div(LAMPORTS_PER_SOL).times(solPrice);
  const total = sizeCost.plus(fee);
  const totalBps = total.div(pay).times(BPS);
  const poolShare = pay.div(mainPoolReserveUsd(JUP_MINT)).times(100);

  // Both quotes pay the same base rate and the size quote loses its 0.8% impact: the cost is those 80 bps.
  expect(share.minus(COST_IMPACT).times(BPS).abs().lt(1)).toBe(true);
  await expect(strip).toContainText(`${usdText(total)} ${rateText(totalBps)}`);
  await openDetails(page);
  await expect(valueOf(page, "Value of the trade (SOL at its Coingecko price)")).toHaveText(usdText(pay));
  await expect(valueOf(page, "Size cost (the rate your size loses)")).toHaveText(
    `${usdText(sizeCost)} (${rateText(share.times(BPS))})`,
  );
  await expect(valueOf(page, "Network fee, estimate (base fee only)")).toHaveText(usdText(fee));
  await expect(valueOf(page, "Total expected cost")).toHaveText(`${usdText(total)} (${rateText(totalBps)})`);
  await expect(valueOf(page, "Rate at about $1 (Jupiter, reference)")).toHaveText(/^1 SOL = [\d,.]+ JUP$/);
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

test("the amount out reads at a glance, grouped by thousands, with the least it can pay", async ({ page }) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/swap");
  // About 2,900 JUP: past a thousand, so the grouping shows.
  await page.getByLabel("You pay").fill(GROUPED_AMOUNT_SOL);
  const receive = page.getByText("You receive", { exact: true }).locator("xpath=following-sibling::p");
  await expect(receive.first()).toHaveText(/^\d{1,3}(,\d{3})+(\.\d+)? JUP$/);
  await expect(receive.nth(1)).toHaveText(/^at least \d{1,3}(,\d{3})+(\.\d+)? JUP at /);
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
      /^Source: both rates from Jupiter quotes of the same pair, so no pool price enters the cost: .+ The SOL price from Coingecko turns it into dollars/,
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

test("a size quote at a better rate than the reference costs only the network fee, and no pool price enters it", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS, BETTER_IMPACT);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await expect(page.getByRole("region", { name: "Cost estimate" })).toContainText("Low cost");
  await openDetails(page);
  await expect(valueOf(page, "Size cost (the rate your size loses)")).toHaveText("$0.00 (0.00% (0 bps))");
  await expect(page.getByText(/pool price of JUP used here/)).toHaveCount(0);
  await expect(
    page.getByText(/both rates from Jupiter quotes of the same pair, so no pool price enters the cost/),
  ).toBeVisible();
});

test("a trade that is a large share of a thin pool turns the cost strip and the button red and names the cost", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS, COST_IMPACT);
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
  await fakeQuotes(page, COST_BPS, LOW_COST_IMPACT);
  await page.goto("/swap");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);

  await expect(page.getByRole("region", { name: "Cost estimate" })).toContainText("Low cost");
  await expect(page.getByRole("button", { name: "Swap", exact: true })).toHaveClass(/bg-app-accent/);
});
