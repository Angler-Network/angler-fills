import { expect, test, type Page } from "@playwright/test";
import { fakeQuotes, SMALL_IMPACT } from "../support/jupiter";
import { installMockWallet, MOCK_WALLET_NAME, SIGN_TRANSACTION } from "../support/mock-wallet";
import { savePageScreenshot } from "../support/screenshot";
import { DEMO_URL } from "../support/servers";

// Runs against the server of the "signing" project, which is not in demo mode: there is no wallet here, and the replay
// has to work without one. The backtest, the guard inputs and the news profile come from the recorded demo server.
const COST_BPS = 10;
const LARGE_IMPACT = "0.05";
const USDC_PRICE = "1";

/** An edge, which the recorded JUP news does not have at this size (see `fakeEdge`). */
const HAS_EDGE = { verdict: "edge", medianMoveBps: "500" };

/** The guard inputs get a USDC price; the backtest gets the edge of the test. */
function patched(
  path: string,
  answer: Record<string, unknown>,
  edge: Record<string, unknown>,
): Record<string, unknown> {
  if (path.endsWith("/guard")) return { ...answer, payPriceUsd: USDC_PRICE };
  if (!path.endsWith("/backtest")) return answer;
  const result = answer["result"] as { edge: Record<string, unknown> };
  return { ...answer, result: { ...result, edge: { ...result.edge, ...edge } } };
}

async function fakeMarket(
  page: Page,
  impact: string,
  edge: Record<string, unknown> = HAS_EDGE,
): Promise<{ sent: string[] }> {
  const sent: string[] = [];
  await fakeQuotes(page, COST_BPS, impact);
  await page.route(/\/api\/swap\/(transaction|send|confirm)/, (route) => {
    sent.push(route.request().url());
    return route.fulfill({ status: 503, json: { error: "upstream_failed", message: "Nothing is sent by a replay." } });
  });
  await page.route(/\/api\/headline\/(backtest|guard|news-profile|timeline)\?/, async (route) => {
    const url = new URL(route.request().url());
    const answer = await (await route.fetch({ url: `${DEMO_URL}${url.pathname}${url.search}` })).json();
    await route.fulfill({ json: patched(url.pathname, answer, edge) });
  });
  // The screen reads the pool's liquidity for the size that blocks: from the recorded server too.
  await page.route(/\/api\/pretrade\/pool\?/, async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({ json: await (await route.fetch({ url: `${DEMO_URL}${url.pathname}${url.search}` })).json() });
  });
  return { sent };
}

for (const { name, impact, verdict } of [
  {
    name: "is allowed",
    impact: SMALL_IMPACT,
    verdict: /^✓ Allowed: estimated cost [\d.]+% \([\d.]+ bps\) is under your 1\.00% \(100 bps\) limit\.$/,
  },
  {
    name: "is blocked",
    impact: LARGE_IMPACT,
    // The quote's impact is also the estimate's, so the cost of both swaps is the first reason.
    // Both swaps at 5% impact and 10 bps of pool fees each way: against the arrival mid each keeps 0.95 x 0.999 of
    // its size, 5.095%, so the two cost 10.19%.
    verdict: /^Blocked: estimated cost 10\.1\d% \(1,?01\d(\.\d)? bps\) is above your 1\.00% \(100 bps\) limit\./,
  },
]) {
  test(`a past headline replayed with no wallet ${name}, with the numbers, and nothing is sent`, async ({ page }) => {
    const market = await fakeMarket(page, impact);
    await page.goto("/headline");
    await page.getByRole("button", { name: "Run backtest" }).click();
    await page.getByRole("button", { name: "Replay a past headline" }).click();
    const replay = page.getByRole("region", { name: /^Replay:/ });
    await expect(replay.getByText(verdict)).toBeVisible();
    await expect(replay.getByText("Replay. Nothing is sent.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Connect wallet" })).toBeVisible();
    await savePageScreenshot(page, `headline-replay-live-${name.replace(" ", "-")}`);
    expect(market.sent).toEqual([]);
  });
}

/** An answer of the arm route at `now` with no matching item. */
function armAnswer(now: Date, recent: readonly Record<string, unknown>[]): Record<string, unknown> {
  return {
    provenance: {
      source: "Angler news",
      endpoint: "/v1/news",
      readAt: now.toISOString(),
      mode: "live",
      cacheSeconds: null,
    },
    cursor: now.toISOString(),
    truncated: false,
    items: [],
    recent,
  };
}

/** Under any minimum importance the rule form starts with, so the armed card has a reason to give. */
const UNDER_THE_MINIMUM = 5;

test("an armed rule shows when it looks next and why the newest headlines did not match", async ({ page }) => {
  await installMockWallet(page, { features: [SIGN_TRANSACTION], cancelFirst: 0 });
  await fakeMarket(page, SMALL_IMPACT);
  const now = new Date();
  const headline = {
    id: 7,
    title: "A quiet headline about Jupiter",
    url: null,
    importanceScore: UNDER_THE_MINIMUM,
    publishedAt: new Date(now.getTime() - 60_000).toISOString(),
    ingestedAt: new Date(now.getTime() - 50_000).toISOString(),
    late: false,
  };
  let armPolls = 0;
  await page.route(/\/api\/headline\/arm\?/, async (route) => {
    armPolls += 1;
    // The poll of the second arming answers late: until it does, nothing of the first arming may show.
    if (armPolls === 2) await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.fulfill({ json: armAnswer(now, [headline]) });
  });
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: MOCK_WALLET_NAME }).click();
  await page.getByRole("button", { name: "Arm", exact: true }).click();
  await expect(page.getByText(/^Watching JUP news\.$/)).toBeVisible();
  await expect(page.getByText(/^Last check \d+s ago, next in \d+ s\.$/)).toBeVisible();
  await expect(page.getByRole("img", { name: /^Next check in \d+ s$/ })).toBeVisible();
  const minimum = await page.getByLabel("Minimum importance").inputValue();
  // Each headline is a news row: its title, then why it did not match.
  const newest = page.getByRole("list", { name: "Newest headlines and why they did not match" });
  await expect(newest.getByText("A quiet headline about Jupiter")).toBeVisible();
  await expect(newest.getByText(`importance ${UNDER_THE_MINIMUM} under ${minimum}`)).toBeVisible();
  await savePageScreenshot(page, "headline-armed");

  await page.getByRole("button", { name: "Disarm" }).click();
  await page.getByRole("button", { name: "Arm", exact: true }).click();
  await expect(page.getByText("Waiting for the first check…")).toBeVisible();
  await expect(page.getByRole("list", { name: "Newest headlines and why they did not match" })).toHaveCount(0);
  await expect(page.getByText(/^Watching JUP news\.$/)).toBeVisible();
});

test("a replay cannot be started while a trigger is being checked", async ({ page }) => {
  await installMockWallet(page, { features: [SIGN_TRANSACTION], cancelFirst: 0 });
  await fakeMarket(page, SMALL_IMPACT);
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await page.route(/\/api\/headline\/guard\?/, () => new Promise(() => undefined));
  await page.getByRole("button", { name: "Replay a past headline" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeDisabled();
});

test("a rule whose edge is not checked arms only once the cost-check-only box is ticked", async ({ page }) => {
  await installMockWallet(page, { features: [SIGN_TRANSACTION], cancelFirst: 0 });
  await fakeMarket(page, SMALL_IMPACT, { verdict: "not_checked", n: 3 });
  await page.route(/\/api\/headline\/arm\?/, (route) => route.fulfill({ json: armAnswer(new Date(), []) }));
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: MOCK_WALLET_NAME }).click();

  await expect(
    page.getByText(/^Edge not checked: fewer than \d+ headlines with a price \(n = 3\)\.$/).first(),
  ).toBeVisible();
  const arm = page.getByRole("button", { name: "Arm", exact: true });
  await expect(arm).toBeDisabled();
  await expect(page.getByText("Tick the box to arm with the cost check only.").first()).toBeVisible();
  const confirm = page.getByRole("checkbox", {
    name: /^Arm with the cost check only: the edge is not checked \(n = 3, needs \d+\)\.$/,
  });
  await expect(confirm).not.toBeChecked();
  await confirm.check();
  await arm.click();
  await expect(page.getByRole("button", { name: "Disarm" })).toBeVisible();
});
