import { expect, test } from "@playwright/test";
import { openDetails } from "../support/report-page";
import { recordedWallet } from "../support/recorded";
import { openSourceChip } from "../support/source-chip";
import { savePageScreenshot } from "../support/screenshot";

const UNREAD_REASON = "rate_limited";

test("a report with fees the RPC did not serve and news that was not read says so on its source lines", async ({
  page,
}) => {
  await page.route("**/api/report/**", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.totals.transactionsNetworkFeeRpcLimited = 2;
    body.totals.swapsNetworkFeeRpcLimited = 2;
    body.latency.news.unreadCoins = [{ symbol: "JUP", reason: UNREAD_REASON }];
    await route.fulfill({ response, json: body });
  });
  await page.goto(`/report/${recordedWallet().address}`);

  const verdict = page.getByRole("region", { name: /^This wallet (paid|beat)/ });
  await expect(verdict.getByText(/^Partial: \d+ of \d+ fees read$/)).toBeVisible();
  await verdict.getByText(/^Partial:/).click();
  await expect(verdict).toContainText("The network fees of 2 swaps (2 transactions) are not in the total cost.");
  await openDetails(page);
  const summaryFees = await openSourceChip(page.getByRole("region", { name: "What your swaps cost" }), "Network fees");
  expect(summaryFees).toContain("2 transactions not read (RPC limited)");
  const tableFee = await openSourceChip(page.getByRole("region", { name: "Swaps", exact: true }), "Network fee");
  expect(tableFee).toContain("2 transactions not read (RPC limited)");
  const news = await openSourceChip(page.getByRole("region", { name: "News before your swaps" }), "News");
  expect(news).toContain("news of 1 coin not read: JUP");
});

test("a report that lacks fees says Partial in one chip, then fills in the total on its own, with no reload", async ({
  page,
}) => {
  const asked = { count: 0 };
  await page.route("**/api/report/**", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    asked.count += 1;
    if (asked.count === 1) {
      body.feesFilling = true;
      body.totals.transactionsNetworkFeeRpcLimited = 3;
      body.totals.swapsNetworkFeeRpcLimited = 3;
    }
    await route.fulfill({ response, json: body });
  });
  await page.goto(`/report/${recordedWallet().address}`);

  const verdict = page.getByRole("region", { name: /^This wallet (paid|beat)/ });
  await expect(verdict.getByText(/^Partial: \d+ of \d+ fees read$/)).toBeVisible();
  await expect(verdict.getByText("Reading the rest in the background")).toBeVisible();
  // The page asks again by itself; the second answer is whole.
  await expect(verdict.getByText(/^Partial:/)).toHaveCount(0, { timeout: 15_000 });
  expect(asked.count).toBe(2);
  await savePageScreenshot(page, "report-partial");
});
