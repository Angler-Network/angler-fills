import { expect, test } from "@playwright/test";
import { expectChartDrawn } from "../support/chart";
import { recordedAtText } from "../support/recorded";
import { openSourceChip } from "../support/source-chip";

const POOLS_ROUTE = "**/api/spot/pools?**";

// The same page on a phone and on a desktop: the source and the time sit next to the figures on both.
test("every figure of the spot screen says its source and when it was read, and the page says it is a recording", async ({
  page,
}) => {
  await page.goto("/swap");
  await expectChartDrawn(page);
  const recorded = recordedAtText();

  await expect(page.getByRole("heading", { name: "Swap", level: 1 })).toBeVisible();
  await expect(page.getByText("Demo: recorded", { exact: true }).first()).toBeVisible();

  // Each block has one chip: the provider (a link to its attribution page) and when it was read. The time opens the text.
  const chart = page.getByRole("region", { name: "Price chart" });
  await expect(chart.getByRole("link", { name: "CoinGecko" }).first()).toHaveAttribute("href", /coingecko\.com/);
  const price = await openSourceChip(chart, "Price");
  expect(price).toContain(`recorded ${recorded}`);
  expect(price).toContain("token pools");
  const candles = await openSourceChip(chart, "Candles");
  expect(candles).toContain("pool OHLCV");
  expect(candles).toContain(`recorded ${recorded}`);
  expect(candles).toMatch(/\d+ 1h candles, last \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d UTC/);

  const pools = page.getByRole("region", { name: "Pools" });
  for (const header of ["Price (USD)", "Liquidity (USD) today", "24h volume (USD)"]) {
    await expect(pools.getByRole("columnheader", { name: header })).toBeVisible();
  }
  const poolSource = await openSourceChip(pools, "Pools, price, liquidity and volume");
  expect(poolSource).toContain("token pools");
  expect(poolSource).toContain(`recorded ${recorded}`);
  expect(poolSource).toContain("liquidity is today's value");

  await page.getByLabel("Search a token or pool").fill("JUP");
  const search = await openSourceChip(page, "Search results");
  expect(search).toContain("pool search");
  expect(search).toContain(`recorded ${recorded}`);
});

test("a live read says the time it was read, its age and how long the server may cache it", async ({ page }) => {
  // 90 s ago reads "1m ago" until 120 s have passed: a slow runner may reach "2m ago", which is as true.
  const readAt = new Date(Date.now() - 90_000).toISOString();
  await page.route(POOLS_ROUTE, async (route) => {
    const answer = await (await route.fetch()).json();
    await route.fulfill({
      json: { ...answer, provenance: { ...answer.provenance, mode: "live", readAt, cacheSeconds: 60 } },
    });
  });
  await page.goto("/swap");

  const clock = readAt.slice("yyyy-mm-ddT".length, "yyyy-mm-ddThh:mm:ss".length);
  const pools = page.getByRole("region", { name: "Pools" });
  const chip = pools.getByRole("group", { name: "Source: Pools, price, liquidity and volume" });
  await expect(chip.getByRole("button")).toHaveText(/^[12]m ago$/);
  await expect(chip.getByRole("button")).toHaveAttribute("title", `read ${clock} UTC`);
  expect(await openSourceChip(pools, "Pools, price, liquidity and volume")).toMatch(
    new RegExp(`read ${clock} UTC \\([12]m ago\\)\\s+cache up to 1m`),
  );
});

test("a pool with less liquidity than the limit is badged thin, in the table and in the chart header", async ({
  page,
}) => {
  let poolCount = 0;
  await page.route(POOLS_ROUTE, async (route) => {
    const answer = await (await route.fetch()).json();
    poolCount = answer.pools.length;
    const thin = answer.pools.map((pool: object) => ({ ...pool, reserveInUsd: "780" }));
    await route.fulfill({ json: { ...answer, pools: thin } });
  });
  await page.goto("/swap");

  await expect(page.getByRole("region", { name: "Price chart" }).getByText("Thin pool", { exact: true })).toBeVisible();
  expect(poolCount).toBeGreaterThan(0);
  await expect(page.getByRole("region", { name: "Pools" }).getByText("Thin", { exact: true })).toHaveCount(poolCount);
});

test("the price of a pool picked from the search names the search as its source, not the pool list", async ({
  page,
}) => {
  await page.goto("/swap");
  await expectChartDrawn(page);
  // A pool of the token on screen is charted from the search result: its price was read by the search, not the pool list.
  await page.getByLabel("Search a token or pool").fill("JUP");
  const result = page
    .getByRole("listbox")
    .getByRole("option", { name: /^JUP\b/ })
    .first();
  await expect(result).toContainText("liquidity");
  await result.click();

  const chart = page.getByRole("region", { name: "Price chart" });
  await expect(chart.getByRole("heading", { name: /JUP/ })).toBeVisible();
  const price = await openSourceChip(chart, "Price");
  expect(price).toContain("pool search");
  expect(price).toContain("recorded ");
});
