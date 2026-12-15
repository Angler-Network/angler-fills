import { expect, test } from "@playwright/test";
import Decimal from "decimal.js";
import example from "../../tests/support/jupiter-quote.example.json";
import { openDetails } from "../support/details";
import { quoteAnswer } from "../support/jupiter";

const SELL_AMOUNT = "1";
/** Base units out per base unit in: the recorded quote's 0.6 at size, a better rate for the card's small reference quote. */
const SIZE_RATE = "0.6";
const REFERENCE_RATE = "0.603";
/** The card's reference quote is far below one SOL. */
const SIZE_LAMPORTS = 1_000_000_000n;
/** The row labels whose values hold the longest text: rates, dollars with four places and bps, and the pool liquidity. */
const ROW_LABELS: (string | RegExp)[] = [
  "Rate at your size (Jupiter)",
  "Rate at about $1, this way (Jupiter)",
  "Rate at about $1, the other way (Jupiter)",
  "Arrival mid (between the two $1 rates)",
  /^Value of the trade \(/,
  "Size impact (against the $1 rate)",
  "Pool fees and spread (the $1 rate against the mid)",
  "Network fee, base and priority",
  "Total, all in",
  "Worst case, at the minimum received",
  "Main pool on Coingecko",
  "This trade, as a share of the pool",
];

test("every value of the pre-trade panel is shown in full inside the swap card", async ({ page }) => {
  // Demo mode has no Jupiter key: the quote route answers a recorded quote for whatever pair the card asks for.
  await page.route("**/api/swap/quote?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const inAmount = query.get("amount") ?? "0";
    const rate = BigInt(inAmount) < SIZE_LAMPORTS ? REFERENCE_RATE : SIZE_RATE;
    const outAmount = new Decimal(inAmount).times(rate).floor();
    return route.fulfill({
      json: quoteAnswer({
        ...example,
        inputMint: query.get("inputMint"),
        outputMint: query.get("outputMint"),
        inAmount,
        outAmount: outAmount.toFixed(),
        otherAmountThreshold: outAmount.times("0.995").floor().toFixed(),
      }),
    });
  });
  await page.goto("/swap");
  const card = page.getByRole("region", { name: "Swap" });
  await card.getByLabel("You pay").fill(SELL_AMOUNT);
  await openDetails(page);
  await expect(card.getByText("Total, all in")).toBeVisible();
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
