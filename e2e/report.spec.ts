import { expect, test } from "@playwright/test";
import Decimal from "decimal.js";
import { recordedWallet } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const Dec = Decimal.clone({ precision: 60 });
const BPS = 10_000;
const TOLERANCE = new Dec("1e-12");

test("the report opens the demo wallet with its swaps, its totals and its latency tax", async ({ page }) => {
  const wallet = recordedWallet();
  await page.goto("/report");

  await expect(page).toHaveURL(new RegExp(`/report/${wallet.address}$`));
  await expect(page.getByRole("heading", { name: "Execution report", level: 1 })).toBeVisible();
  await expect(page.getByText(wallet.address)).toBeVisible();
  await expect(page.getByText("Coingecko").first()).toBeVisible();

  const rows = page.getByRole("table", { name: "Swaps, most expensive first" }).locator("tbody tr");
  await expect(rows).toHaveCount(wallet.swaps);
  const tile = (label: string) =>
    page
      .getByRole("region", { name: "What your swaps cost" })
      .getByText(label, { exact: true })
      .locator("xpath=following-sibling::dd[1]");
  const counted = await Promise.all(
    ["Swaps priced", "No market price", "Invalid amount"].map(async (label) => Number(await tile(label).innerText())),
  );
  expect(counted.reduce((sum, count) => sum + count, 0)).toBe(wallet.swaps);
  await expect(tile("Total cost")).toHaveText(/^\$[\d,]+\.\d+$/);
  await expect(tile("Cost")).toHaveText(/^-?[\d.]+ bps$/);

  const latency = page.getByRole("region", { name: "Latency tax" });
  await expect(latency.getByRole("heading", { name: "Latency tax" })).toBeVisible();
  await expect(latency.getByText("Swaps with news", { exact: true })).toBeVisible();
  await expect(latency.getByRole("table", { name: "Latency tax by swap" }).locator("tbody tr")).toHaveCount(
    wallet.swaps,
  );
  await savePageScreenshot(page, "report");
});

test("a row's exact values add up: the total is the price cost plus the network fee, and the bps follow from it", async ({
  page,
}) => {
  const wallet = recordedWallet();
  await page.goto(`/report/${wallet.address}`);

  const first = page.getByRole("table", { name: "Swaps, most expensive first" }).locator("tbody tr").first();
  await first.getByText("Exact values").click();
  const entries = await first
    .locator("dl > div")
    .evaluateAll((items) =>
      items.map((item) => [item.querySelector("dt")?.textContent ?? "", item.querySelector("dd")?.textContent ?? ""]),
    );
  const exact = new Map(entries as [string, string][]);
  const value = (label: string) => new Dec(exact.get(label) ?? "NaN");
  // A row whose fee could not be read has no fee line: its cost is the price cost alone.
  const networkFee = exact.has("Network fee") ? value("Network fee") : new Dec(0);

  expect(
    value("Price cost")
      .minus(value("Sold worth").minus(value("Bought worth")))
      .abs()
      .lt(TOLERANCE),
  ).toBe(true);
  expect(value("Total cost").minus(value("Price cost").plus(networkFee)).abs().lt(TOLERANCE)).toBe(true);
  expect(
    value("Cost in bps")
      .minus(value("Total cost").div(value("Sold worth")).times(BPS))
      .abs()
      .lt(TOLERANCE),
  ).toBe(true);
  expect(value("Fill price, sold per bought").gt(0)).toBe(true);
  expect(value("Market price, sold per bought").gt(0)).toBe(true);
});
