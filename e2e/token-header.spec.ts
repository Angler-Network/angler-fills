import { expect, test } from "@playwright/test";

const LOGO_HOST = "https://coin-images.coingecko.com/**";
const PIXEL = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';

test("the token header shows the logo, the listed mark, the price and the 24 hour change with their source", async ({
  page,
}) => {
  await page.route(LOGO_HOST, (route) => route.fulfill({ contentType: "image/svg+xml", body: PIXEL }));
  await page.goto("/swap");
  const header = page.getByRole("group", { name: "JUP price" });

  await expect(header.getByRole("heading", { name: /^JUP/ })).toBeVisible();
  await expect(header.locator("img")).toHaveAttribute("src", /^https:\/\/coin-images\.coingecko\.com\//);
  await expect(header.getByText("Listed on CoinGecko")).toBeVisible();
  await expect(header.getByText(/^[+-]?[\d,]+\.\d\d% 24h$/)).toBeVisible();
  await expect(header.getByRole("group", { name: "Source: Price and 24h change", exact: true })).toBeVisible();
});

test("a logo that does not load is replaced by the token's initials", async ({ page }) => {
  await page.route(LOGO_HOST, (route) => route.abort());
  await page.goto("/swap");
  const header = page.getByRole("group", { name: "JUP price" });
  await expect(header.getByText("JU", { exact: true })).toBeVisible();
  await expect(header.locator("img")).toHaveCount(0);
});

test("a search row shows the logo, whether Coingecko lists the token, and the liquidity over its pools", async ({
  page,
}) => {
  await page.route(LOGO_HOST, (route) => route.fulfill({ contentType: "image/svg+xml", body: PIXEL }));
  await page.goto("/swap");
  await page.getByLabel("Search a token or pool").fill("jup");
  const row = page.getByRole("listbox", { name: "Search results" }).getByRole("option", { name: /^JUP/ }).first();

  await expect(row.locator("img")).toBeVisible();
  await expect(row.getByText("Listed on CoinGecko")).toBeVisible();
  await expect(row.getByText(/^\$[\d.]+[KMB]? liquidity today in \d+ pools?$/)).toBeVisible();
});
