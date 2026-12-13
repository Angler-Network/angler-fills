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

test.describe("price tape", () => {
  test.use({ viewport: WIDE });
  /** Copies of each pill added in the page, so the tape is wider than the screen, as it is live with ten tokens. */
  const PILL_COPIES = 6;

  test("each of its two copies keeps the width of its pills, so the second never starts on the first", async ({
    page,
  }) => {
    await page.goto("/report");
    const tape = page.locator(".ticker-tape-track");
    await expect(tape).toBeVisible();
    const overflow = await tape.evaluate((track, copies) => {
      for (const list of track.querySelectorAll(":scope > li > ul")) {
        const pills = [...list.children];
        for (let index = 0; index < copies; index += 1) pills.forEach((pill) => list.append(pill.cloneNode(true)));
      }
      return [...track.querySelectorAll(":scope > li")].map((copy) => {
        const list = copy.querySelector(":scope > ul");
        const last = list?.lastElementChild?.getBoundingClientRect().right ?? 0;
        return last - copy.getBoundingClientRect().right;
      });
    }, PILL_COPIES);
    expect(overflow).toHaveLength(2);
    for (const pixels of overflow) expect(pixels).toBeLessThanOrEqual(1);
  });
});

test("the top bar links the repository, and with GitHub out of reach it shows no star count, never a 0", async ({
  page,
}) => {
  await page.goto("/report");
  const github = page.getByRole("banner").getByRole("link", { name: /^Source on GitHub/ });
  await expect(github).toHaveAttribute("href", "https://github.com/Angler-Network/angler-fills");
  // The e2e servers reach no outside host, so the count cannot be read.
  await expect(github).toHaveAccessibleName("Source on GitHub");
  await expect(github).not.toContainText("0");
});

test("the footer says what the app is part of, links the family and the data source, and no demo before it is set", async ({
  page,
}) => {
  await page.goto("/report");
  const footer = page.getByRole("contentinfo", { name: "Site" });
  for (const [name, href] of [
    ["Part of Angler", "https://www.angler.network"],
    ["News by Angler", "https://news.angler.network"],
    ["Angler Movers", "https://movers.angler.network"],
    ["Angler Fills", "https://fills.angler.network"],
    ["Angler Pocket", "https://pocket.angler.network"],
    ["Source on GitHub", "https://github.com/Angler-Network/angler-fills"],
    ["Data by CoinGecko", "https://www.coingecko.com/en/api"],
  ] as const) {
    await expect(footer.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  await expect(footer.getByRole("link", { name: "Watch the demo" })).toHaveCount(0);
});
