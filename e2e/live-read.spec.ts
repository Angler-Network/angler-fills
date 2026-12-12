import { expect, test, type Page } from "@playwright/test";
import { JUP_MINT } from "./support/recorded";
import { DEMO_URL } from "./support/servers";

// Runs against the server of the "signing" project, which is not in demo mode. The answers come from the recorded
// demo server with a live provenance, so the page sees a live read of the age the test chooses.
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const SHORT_CACHE_SECONDS = 2;
const LONG_CACHE_SECONDS = 60;
const REFRESH_CACHE_SECONDS = 6;
const SLOW_REFRESH_MS = 1_500;

type Fake = {
  readAt: () => string;
  /** What the server's clock says when it answers. Absent: the answer has no server time. */
  servedAt?: () => string;
  cacheSeconds: number;
  /** Every pools read after the first waits this long, so a refresh is in flight for a while. */
  slowRefreshMs?: number;
};

async function fakeLiveReads(page: Page, fake: Fake): Promise<{ poolReads: () => number }> {
  let poolReads = 0;
  await page.route(/\/api\/(swap|pretrade|gauge|report)[/?]/, (route) =>
    route.fulfill({ status: 503, json: { error: "upstream_failed", message: "Not available here." } }),
  );
  await page.route(/\/api\/spot\/(pools|candles)\?/, async (route) => {
    const url = new URL(route.request().url());
    const isPools = url.pathname.endsWith("/pools");
    if (isPools) poolReads += 1;
    const answer = await (await route.fetch({ url: `${DEMO_URL}${url.pathname}${url.search}` })).json();
    if (isPools && poolReads > 1 && fake.slowRefreshMs !== undefined) {
      await new Promise((resolve) => setTimeout(resolve, fake.slowRefreshMs));
    }
    await route.fulfill({
      json: {
        ...answer,
        provenance: {
          ...answer.provenance,
          mode: "live",
          cacheSeconds: fake.cacheSeconds,
          readAt: fake.readAt(),
          ...(fake.servedAt && { servedAt: fake.servedAt() }),
        },
      },
    });
  });
  return { poolReads: () => poolReads };
}

test.afterEach(async ({ page }) => {
  // The page reads again on a timer: close it before the faked routes go, so no read reaches the real server.
  await page.goto("about:blank");
  await page.unrouteAll({ behavior: "wait" });
});

const hoursAgo = (hours: number) => () => new Date(Date.now() - hours * HOUR_MS - MINUTE_MS).toISOString();

test("a page whose newest read is hours old says Stale, not Live", async ({ page }) => {
  await fakeLiveReads(page, { readAt: hoursAgo(5), cacheSeconds: LONG_CACHE_SECONDS });
  await page.goto(`/swap?token=${JUP_MINT}`);
  await expect(page.getByText(/^Stale · 5 h [12] min$/).first()).toBeVisible();
  await expect(page.getByText("Live", { exact: true })).toHaveCount(0);
});

test("an open page reads again and stays Live", async ({ page }) => {
  const reads = await fakeLiveReads(page, {
    readAt: () => new Date().toISOString(),
    cacheSeconds: SHORT_CACHE_SECONDS,
  });
  await page.goto(`/swap?token=${JUP_MINT}`);
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  await expect.poll(reads.poolReads, { timeout: 10_000 }).toBeGreaterThan(2);
  await expect(page.getByText(/^Stale · /)).toHaveCount(0);
});

test("the age of a read comes from the server's clock, not the browser's", async ({ page }) => {
  // The browser's clock says the read is 5 hours old; the server says it answered 10 s after the read.
  await fakeLiveReads(page, {
    readAt: hoursAgo(5),
    servedAt: () => new Date(Date.now() - 5 * HOUR_MS - 50_000).toISOString(),
    cacheSeconds: LONG_CACHE_SECONDS,
  });
  await page.goto(`/swap?token=${JUP_MINT}`);
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^Stale · /)).toHaveCount(0);
});

test("a stale page says Live while a refresh is in flight, and Stale again if it brings nothing newer", async ({
  page,
}) => {
  await fakeLiveReads(page, {
    readAt: hoursAgo(5),
    cacheSeconds: REFRESH_CACHE_SECONDS,
    slowRefreshMs: SLOW_REFRESH_MS,
  });
  await page.goto(`/swap?token=${JUP_MINT}`);
  await expect(page.getByText(/^Stale · /).first()).toBeVisible();
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^Stale · /).first()).toBeVisible();
});
