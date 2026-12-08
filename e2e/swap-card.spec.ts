import { expect, test, type Page } from "@playwright/test";
import Decimal from "decimal.js";
import { fakeQuotes, quoteAtCost } from "./support/jupiter";
import { firstPoolReserveUsd, JUP_MINT, recordedPrices, SOL_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const Dec = Decimal.clone({ precision: 60 });
const COST_BPS = 80;
const AMOUNT_SOL = "1";
const LAMPORTS_PER_SOL = 1_000_000_000;
const JUP_UNITS = 1_000_000;
const BASE_FEE_LAMPORTS = 5000;
const BPS = 10_000;

const usd = (value: Decimal, places: number) => `$${value.toFixed(places, Dec.ROUND_HALF_UP)}`;
const valueOf = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator("xpath=following-sibling::span");

test("the pre-trade panel shows the cost of the recorded pair, the trade's share of the pool and the Am I late gauge", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/");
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
  const poolShare = pay.div(firstPoolReserveUsd(JUP_MINT)).times(100);

  await expect(page.getByRole("heading", { name: "Expected cost of this trade" })).toBeVisible();
  await expect(valueOf(page, "You pay (SOL at Coingecko price)")).toHaveText(usd(pay, 2));
  await expect(valueOf(page, "You receive (JUP at Coingecko price)")).toHaveText(usd(receive, 2));
  await expect(valueOf(page, "Price cost (pay minus receive)")).toHaveText(usd(priceCost, 4));
  await expect(valueOf(page, "Network fee, estimate (base fee only)")).toHaveText(usd(fee, 4));
  await expect(valueOf(page, "Total expected cost")).toHaveText(`${usd(total, 4)} (${totalBps.toFixed(1)} bps)`);
  await expect(valueOf(page, "This trade, as a share of the pool")).toHaveText(`${poolShare.toFixed(3)}%`);

  await expect(page.getByRole("heading", { name: "Am I late?" })).toBeVisible();
  await expect(valueOf(page, "Newest news on JUP, ingested by Angler")).toContainText(/\(recorded\)$/);
  await expect(valueOf(page, "Median share of the move already done at this age")).toHaveText(/^\d+(\.\d+)?%$/);
  await expect(valueOf(page, "Past items it comes from")).toHaveText(/^\d+ items on \d+ tokens?$/);
  await savePageScreenshot(page, "swap-card");
});

test("the swap button is disabled in demo mode and says why, even with a quote", async ({ page }) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto("/");
  await page.getByLabel("You pay").fill(AMOUNT_SOL);
  await expect(page.getByText("You receive (estimate)")).toBeVisible();

  await expect(page.getByRole("button", { name: "Swap", exact: true })).toBeDisabled();
  await expect(page.getByText(/^Swapping is disabled in demo mode\./)).toBeVisible();
});
