import { expect, test } from "@playwright/test";

const TABLET = { width: 820, height: 1000 };
const WIDE = { width: 1920, height: 1080 };
/** The page padding on each side. */
const PAGE_PADDING_PX = 16;
const WIDE_CONTENT_MIN_PX = 1400;

test.describe("tablet width", () => {
  test.use({ viewport: TABLET });

  test("the swap card takes the full width of the page, not the left half", async ({ page }) => {
    await page.goto("/swap");
    const card = await page.getByRole("region", { name: "Swap", exact: true }).boundingBox();
    expect(card?.width).toBeGreaterThanOrEqual(TABLET.width - 2 * PAGE_PADDING_PX - 1);
  });
});

test.describe("wide screen", () => {
  test.use({ viewport: WIDE });

  test("the tables may use more than the old 1,280 px", async ({ page }) => {
    await page.goto("/report");
    const main = await page.locator("main").boundingBox();
    expect(main?.width).toBeGreaterThanOrEqual(WIDE_CONTENT_MIN_PX);
  });
});
