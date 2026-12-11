import { expect, test, type Page } from "@playwright/test";
import { JUP_MINT } from "./support/recorded";
import { DEMO_URL } from "./support/servers";

// Runs against the server of the "signing" project, which is not in demo mode. The answers come from the recorded
// demo server with a live provenance, so the page sees a live read of the age the test chooses.
const CACHE_SECONDS = 2;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

async function fakeLiveReads(page: Page, readAt: () => string): Promise<{ poolReads: () => number }> {
  let poolReads = 0;
  await page.route(/\/api\/(swap|pretrade|gauge|report)[/?]/, (route) =>
    route.fulfill({ status: 503, json: { error: "Not available here." } }),
  );
  await page.route(/\/api\/spot\/(pools|candles)\?/, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/pools")) poolReads += 1;
    const answer = await (await route.fetch({ url: `${DEMO_URL}${url.pathname}${url.search}` })).json();
    await route.fulfill({
      json: {
        ...answer,
        provenance: { ...answer.provenance, mode: "live", cacheSeconds: CACHE_SECONDS, readAt: readAt() },
      },
    });
  });
  return { poolReads: () => poolReads };
}

test("a page whose newest read is hours old says Stale, not Live", async ({ page }) => {
  await fakeLiveReads(page, () => new Date(Date.now() - 5 * HOUR_MS - MINUTE_MS).toISOString());
  await page.goto(`/?token=${JUP_MINT}`);
  await expect(page.getByText(/^Stale · 5 h [12] min$/).first()).toBeVisible();
  await expect(page.getByText("Live", { exact: true })).toHaveCount(0);
});

test("an open page reads again and stays Live", async ({ page }) => {
  const reads = await fakeLiveReads(page, () => new Date().toISOString());
  await page.goto(`/?token=${JUP_MINT}`);
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  await expect.poll(reads.poolReads, { timeout: 10_000 }).toBeGreaterThan(2);
  await expect(page.getByText(/^Stale · /)).toHaveCount(0);
});
