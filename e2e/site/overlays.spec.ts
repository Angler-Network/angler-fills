import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * Every overlay of the app, opened at the top of a page, half way down and at the bottom, in the overlay projects
 * (WebKit and Chromium, at 1440 and at 390). Each one must be on top of everything (the sticky top bar, the price tape,
 * the phone's tab bar) and inside the window, and the page must not scroll sideways. Each state is saved as a screenshot.
 */

type Spot = "top" | "middle" | "bottom";
const SPOTS: readonly Spot[] = ["top", "middle", "bottom"];
/** Points inside the box, in from each corner past the rounding of a sheet's corners, that must belong to the overlay. */
const INSET_PX = 12;

/**
 * Scrolls once the pools and the candles have drawn, and fails if a middle or bottom spot did not move. The candles are
 * read only after the pools, and their source line adds to the chart's height: a scroll made before it lands is shifted.
 */
async function scrollTo(page: Page, spot: Spot): Promise<number> {
  await expect(page.getByRole("region", { name: "Pools" }).locator("tbody tr").first()).toBeVisible();
  await expect(page.getByRole("group", { name: "Source: Candles" })).toBeVisible();
  const scrolled = await page.evaluate((where) => {
    const end = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, where === "top" ? 0 : where === "middle" ? end / 2 : end);
    return window.scrollY;
  }, spot);
  if (spot !== "top") expect(scrolled, `the page scrolled to its ${spot}`).toBeGreaterThan(0);
  return scrolled;
}

/** The overlay is inside the window and nothing is drawn over it: the topmost element at its corners and centre is its own. */
async function expectOnTop(page: Page, overlay: Locator): Promise<void> {
  await expect(overlay).toBeVisible();
  const box = await overlay.boundingBox();
  if (box === null) throw new Error("the overlay has no box");
  const viewport = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual((viewport?.height ?? 0) + 0.5);
  const points = [
    [box.x + INSET_PX, box.y + INSET_PX],
    [box.x + box.width - INSET_PX, box.y + INSET_PX],
    [box.x + INSET_PX, box.y + box.height - INSET_PX],
    [box.x + box.width - INSET_PX, box.y + box.height - INSET_PX],
    [box.x + box.width / 2, box.y + box.height / 2],
  ];
  const covered = await overlay.evaluate(
    (element, list) =>
      list.filter(([x, y]) => {
        const top = document.elementFromPoint(x ?? 0, y ?? 0);
        return top === null || !element.contains(top);
      }).length,
    points,
  );
  expect(covered, "points of the overlay covered by something else").toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(
    0,
  );
}

async function shoot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `screenshots/${test.info().project.name}/overlay-${name}.png` });
}

for (const spot of SPOTS) {
  test(`the wallet dialog opens on top of everything, ${spot} of the page`, async ({ page }) => {
    await page.goto("/swap");
    const scrolled = await scrollTo(page, spot);
    // A pointer click where the button is drawn: Playwright's own click scrolls the button into view first, past the
    // page's scroll padding, which a person's click never does.
    const opener = await page.getByRole("button", { name: "Connect wallet" }).boundingBox();
    if (opener === null) throw new Error("the Connect wallet button has no box");
    await page.mouse.click(opener.x + opener.width / 2, opener.y + opener.height / 2);
    const dialog = page.getByRole("dialog", { name: "Connect a Solana wallet" });
    await expectOnTop(page, dialog);
    await expect(dialog).toContainText("No Solana wallet found");
    // The page behind stays where it was and does not scroll while it is open: one scrollbar.
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("hidden");
    await shoot(page, `wallet-${spot}`);

    // The focus stays inside, Escape closes it and gives the focus back to the button without moving the page.
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Connect wallet" })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
  });

  test(`a source chip opens its text on top, ${spot} of the page`, async ({ page }) => {
    await page.goto("/swap");
    const chips = page.getByRole("group", { name: /^Source:/ });
    await expect(chips.first()).toBeVisible();
    const chip = spot === "bottom" ? chips.last() : spot === "middle" ? chips.nth(1) : chips.first();
    await chip.scrollIntoViewIfNeeded();
    const button = chip.getByRole("button");
    await button.click();
    const panel = page.locator(`[id="${(await button.getAttribute("aria-controls")) ?? ""}"]`);
    await expectOnTop(page, panel);
    await shoot(page, `source-chip-${spot}`);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  });
}

test("the token search lists its results on top, inside the window", async ({ page }) => {
  await page.goto("/swap");
  await page.getByLabel("Search a token or pool").fill("jup");
  const results = page.getByRole("listbox");
  await expect(results.getByRole("option").first()).toBeVisible();
  await expectOnTop(page, results);

  // In every row the listed mark and the liquidity line are each inside the row and neither is drawn over the other.
  const options = await results.getByRole("option").all();
  for (const option of options) {
    const [row, mark, liquidity] = await Promise.all([
      option.boundingBox(),
      option.getByText(/^(Listed on CoinGecko|Not a listed coin)$/).boundingBox(),
      option.getByText(/^\S+ liquidity today in \d+ pools?$/).boundingBox(),
    ]);
    if (row === null || mark === null || liquidity === null) throw new Error("a search row has no box");
    for (const box of [mark, liquidity]) {
      expect(box.x).toBeGreaterThanOrEqual(row.x - 0.5);
      expect(box.y).toBeGreaterThanOrEqual(row.y - 0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(row.x + row.width + 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(row.y + row.height + 0.5);
    }
    const apart =
      mark.x + mark.width <= liquidity.x ||
      liquidity.x + liquidity.width <= mark.x ||
      mark.y + mark.height <= liquidity.y ||
      liquidity.y + liquidity.height <= mark.y;
    expect(apart, "the listed mark and the liquidity line do not overlap").toBe(true);
  }
  await shoot(page, "search-results");
});

test("on a phone the arm sheet opens over the page and above the tab bar, and Escape closes it", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The sheet is for a phone.");
  await page.goto("/headline");
  await page.getByRole("button", { name: "Replay a headline", exact: true }).click();
  const sheet = page.locator("#arm-sheet");
  await expect(sheet).toBeVisible();
  const box = await sheet.boundingBox();
  const nav = await page.getByRole("navigation", { name: "Screens" }).boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual((nav?.y ?? 0) + 0.5);
  await expectOnTop(page, sheet);
  await shoot(page, "arm-sheet");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});
