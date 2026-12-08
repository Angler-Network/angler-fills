import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The spot chart drawn from candles: the container says how many candles it was given (`data-candles`), and a canvas is
 * in it. A canvas alone proves nothing: the widget draws one with no data. Once the pool chart is drawn by
 * @angler/charts, the container of the widget says `data-chart="loading"` until it has drawn, and `"error"` when the
 * browser cannot; the lightweight-charts version has no such attribute.
 */
export async function expectChartDrawn(page: Page): Promise<Locator> {
  const chart = page.getByRole("group", { name: "Pool price candles" });
  await expect(chart).toHaveAttribute("data-candles", /^[1-9]\d*$/);
  await expect(chart.locator("canvas").first()).toBeVisible();
  await expect(chart.locator('[data-chart="loading"], [data-chart="error"]')).toHaveCount(0);
  return chart;
}
