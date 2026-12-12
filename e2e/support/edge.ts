import type { Page } from "@playwright/test";

/**
 * The recorded JUP news moves the price less than the round trip costs, so the edge check blocks the default rule. A test
 * of what the guard does with a rule that has an edge reads the recorded backtest and gives it one.
 */
export async function fakeEdge(page: Page): Promise<void> {
  await page.route(/\/api\/headline\/backtest\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.result.edge = { ...body.result.edge, verdict: "edge", medianMoveBps: "500" };
    await route.fulfill({ response, json: body });
  });
}
