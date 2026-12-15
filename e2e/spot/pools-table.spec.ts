import { expect, test } from "@playwright/test";
import { openDetails } from "../support/details";
import { fakeQuotes } from "../support/jupiter";
import { JUP_MINT, SOL_MINT } from "../support/recorded";

const COST_BPS = 40;
const NOT_CREDIBLE = "Liquidity not credible";

test("the first row of the pools table, the chart and the swap card name the same pool, and the table says so", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS);
  await page.goto(`/swap?token=${JUP_MINT}`);
  const pools = page.getByRole("region", { name: "Pools" });
  const first = pools.locator("tbody tr").first();

  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(first.getByText("Main pool", { exact: true })).toBeVisible();
  const name = (await first.getByRole("button").innerText()).trim();
  await expect(page.getByRole("region", { name: "Price chart" }).getByRole("heading", { name })).toBeVisible();

  const answer = await (await page.request.get(`/api/pretrade/pool?token=${JUP_MINT}`)).json();
  expect(answer.pool.name).toBe(name);
  await page.getByLabel("You pay").fill("1");
  await openDetails(page);
  const card = page.getByRole("region", { name: "Swap", exact: true });
  const dex = answer.pool.dex === null ? "" : ` on ${answer.pool.dex}`;
  await expect(card.getByText(`Liquidity today, main pool on Coingecko: ${name}${dex}`)).toBeVisible();
  await expect(first).toContainText(answer.pool.dex ?? "Unknown");
});

test("a token's pools where it is the quote side are under More pools, and a pool whose liquidity is not credible is last", async ({
  page,
}) => {
  await page.goto(`/swap?token=${SOL_MINT}`);
  const pools = page.getByRole("region", { name: "Pools" });
  const first = pools.locator("tbody tr").first();
  await expect(first).toContainText("SOL / USDC");
  await expect(first.getByText("Main pool", { exact: true })).toBeVisible();

  const more = pools.locator("details");
  await more.getByText(/^More pools \(\d+\)/).click();
  const rows = await more.locator("tbody tr").allTextContents();
  expect(rows.length).toBeGreaterThan(1);
  const flagged = rows.map((row) => row.includes(NOT_CREDIBLE));
  const firstFlagged = flagged.indexOf(true);
  expect(firstFlagged).toBeGreaterThan(0);
  expect(flagged.slice(firstFlagged).every(Boolean)).toBe(true);
  await expect(pools.locator("tbody tr").first().getByText(NOT_CREDIBLE)).toHaveCount(0);
});
