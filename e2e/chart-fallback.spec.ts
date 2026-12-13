import { expect, test } from "@playwright/test";

// No GPU and no software rasterizer: the browser has neither WebGPU nor WebGL2, as with hardware acceleration off.
test.use({ launchOptions: { args: ["--disable-gpu", "--disable-software-rasterizer"] } });

test("a browser that cannot run the chart widget gets the close prices as a plain line, and the summary keeps its data", async ({
  page,
}) => {
  await page.goto("/swap");
  const chart = page.getByRole("group", { name: "Pool price candles" });
  await expect(chart).toHaveAttribute("data-candles", /^[1-9]\d*$/);
  await expect(chart.locator('[data-chart="error"]')).toHaveCount(1);

  const fallback = chart.getByRole("figure", { name: "Close prices" });
  await expect(fallback.locator("polyline")).toHaveAttribute("points", /^[\d.]+,[\d.]+( [\d.]+,[\d.]+)+$/);
  await expect(fallback.getByText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} UTC$/)).toHaveCount(2);
  await expect(fallback).toContainText("The interactive chart needs WebGPU or WebGL2.");

  const summary = chart.locator(".sr-only");
  await expect(summary).toContainText(/^1h candles\. Last: /);
  await expect(summary).not.toContainText("no data");
});
