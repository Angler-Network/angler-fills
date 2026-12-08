import { expect, test } from "@playwright/test";
import { expectChartDrawn } from "./support/chart";
import { USDC_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const CANDLES_ROUTE = "/api/spot/candles";

test("searching a token and picking its pool charts that pool", async ({ page }) => {
  await page.goto("/");
  await expectChartDrawn(page);

  await page.getByLabel("Search a token or pool").fill("JUP");
  const result = page.getByRole("button", { name: /^JUP \/ USDC/ }).first();
  await expect(result).toContainText("liquidity");
  const [candles] = await Promise.all([
    page.waitForResponse((response) => response.url().includes(CANDLES_ROUTE)),
    result.click(),
  ]);

  expect(candles.ok()).toBe(true);
  await expect(
    page.getByRole("region", { name: "Price chart" }).getByRole("heading", { name: "JUP / USDC" }),
  ).toBeVisible();
  await expectChartDrawn(page);
  await expect(page.getByText("Pool candles")).toBeVisible();
  await savePageScreenshot(page, "spot");
});

for (const { label, timeframe } of [
  { label: "1m", timeframe: "minute" },
  { label: "1D", timeframe: "day" },
]) {
  test(`the ${label} button loads that timeframe's candles and the chart stays drawn`, async ({ page }) => {
    await page.goto("/");
    await expectChartDrawn(page);

    const [candles] = await Promise.all([
      page.waitForResponse((response) => response.url().includes(CANDLES_ROUTE)),
      page.getByRole("button", { name: label, exact: true }).click(),
    ]);

    expect(new URL(candles.url()).searchParams.get("timeframe")).toBe(timeframe);
    expect(candles.ok()).toBe(true);
    await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expectChartDrawn(page);
  });
}

// Pools and search answer what Coingecko answers; the browser fakes the answer for the states a recording does not hold.
const POOLS_ROUTE = "**/api/spot/pools?**";
const SEARCH_ROUTE = "**/api/spot/search?**";
const COINGECKO_DOWN = { error: "Coingecko could not be read. Try again in a moment." };

const emptyAndErrorStates = [
  {
    name: "a token with no pool",
    answer: { status: 200, json: [] },
    expected: [
      "Coingecko lists no pool for this token, so there is no chart.",
      "Coingecko lists no pools for this token.",
    ],
  },
  {
    name: "Coingecko failing",
    answer: { status: 502, json: COINGECKO_DOWN },
    expected: [COINGECKO_DOWN.error, COINGECKO_DOWN.error],
  },
];

for (const { name, answer, expected } of emptyAndErrorStates) {
  test(`${name} says so instead of drawing a chart`, async ({ page }) => {
    await page.route(POOLS_ROUTE, (route) => route.fulfill(answer));
    await page.goto(`/?token=${USDC_MINT}`);

    const chartPanel = page.getByRole("region", { name: "Price chart" });
    await expect(chartPanel.getByText(expected[0] ?? "")).toBeVisible();
    await expect(page.getByRole("region", { name: "Pools" }).getByText(expected[1] ?? "")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await savePageScreenshot(page, `spot-${name.replaceAll(" ", "-")}`);
  });
}

test("a search with no match says no pools were found", async ({ page }) => {
  await page.route(SEARCH_ROUTE, (route) => route.fulfill({ json: [] }));
  await page.goto("/");

  await page.getByLabel("Search a token or pool").fill("zzzzzz");
  await expect(page.getByText("No pools found.")).toBeVisible();
});
