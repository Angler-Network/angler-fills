import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The spot chart with a drawn canvas in it. Once the pool chart is drawn by @angler/charts its container says
 * `data-chart="loading"` until the widget has drawn and `"error"` when the browser cannot; the lightweight-charts version
 * has no such attribute and draws at once.
 */
export async function expectChartDrawn(page: Page): Promise<Locator> {
  const chart = page.getByRole("group", { name: "Pool price candles" });
  await expect(chart.locator("canvas").first()).toBeVisible();
  await expect(chart.locator('[data-chart="loading"], [data-chart="error"]')).toHaveCount(0);
  return chart;
}
