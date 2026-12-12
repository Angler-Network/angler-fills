import { expect, test } from "@playwright/test";
import example from "../lib/jupiter/quote.example.json";
import { openDetails } from "./support/details";
import { quoteAnswer } from "./support/jupiter";

const SELL_AMOUNT = "1";
/** The row labels whose values hold the longest text: dollars with four places and bps, and the pool liquidity. */
const ROW_LABELS: (string | RegExp)[] = [
  /^You pay \(/,
  /^You receive \(/,
  "Total expected cost",
  "Worst case, at the minimum received",
  "Main pool on Coingecko",
  "This trade, as a share of the pool",
];

test("every value of the pre-trade panel is shown in full inside the swap card", async ({ page }) => {
  // Demo mode has no Jupiter key: the quote route answers a recorded quote for whatever pair the card asks for.
  await page.route("**/api/swap/quote?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    return route.fulfill({
      json: quoteAnswer({
        ...example,
        inputMint: query.get("inputMint"),
        outputMint: query.get("outputMint"),
        inAmount: query.get("amount"),
        outAmount: "600000000",
        otherAmountThreshold: "597000000",
      }),
    });
  });
  await page.goto("/swap");
  const card = page.getByRole("region", { name: "Swap" });
  await card.getByLabel("You pay").fill(SELL_AMOUNT);
  await openDetails(page);
  await expect(card.getByText("Total expected cost")).toBeVisible();
  await expect(card.getByText("Main pool on Coingecko")).toBeVisible();
  const cardBox = await card.boundingBox();

  for (const label of ROW_LABELS) {
    const value = card.getByText(label).first().locator("xpath=following-sibling::span");
    await expect(value, String(label)).toHaveText(/\d/);
    const box = await value.boundingBox();
    expect(
      box && cardBox && box.x + box.width <= cardBox.x + cardBox.width,
      `${String(label)} ends inside the card`,
    ).toBe(true);
    const clipped = await value.evaluate((element) => element.scrollWidth > element.clientWidth);
    expect(clipped, `${String(label)} is cut off`).toBe(false);
  }
});
