import { expect, test } from "@playwright/test";
import { fakeQuotes, SMALL_IMPACT } from "../support/jupiter";

const COST_BPS = 10;

const STEPS = [
  "1. The headline",
  "2. Why it counts for JUP",
  "3. The CoinGecko minute candles",
  "4. The Jupiter quote, read now",
  "5. The guard's decision",
  "6. The JSON answers",
];

test("the landing's replay link opens the featured rule and replays its newest priced headline step by step, with one backtest and one replay", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS, SMALL_IMPACT);
  const reads = { backtest: 0, guard: 0 };
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === "/api/headline/backtest") reads.backtest += 1;
    if (pathname === "/api/headline/guard") reads.guard += 1;
  });
  await page.goto("/");
  const featured = page.getByRole("region", { name: "Featured rule" });
  const runHref = await featured.getByRole("link", { name: "Run this backtest" }).getAttribute("href");
  const replay = featured.getByRole("link", { name: "Replay a headline step by step" });
  await expect(replay).toHaveAttribute("href", `${runHref}&replay=newest`);
  await replay.click();

  const chain = page.getByRole("region", { name: "One headline, step by step" });
  await expect(chain.getByText(/^(✓ Allowed|Blocked):/)).toBeVisible();
  for (const step of STEPS) await expect(chain.getByRole("heading", { name: step })).toBeVisible();
  await expect(chain.getByText(/Angler read it \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d UTC/)).toBeVisible();
  await expect(chain.getByText(/^Angler tagged this headline JUP/)).toContainText(/scored at [\d.]+ or more count/);
  await expect(chain.getByText(/^Entry: the close of the candle that opens /)).toBeVisible();
  await expect(chain.getByText(/^Exit: the close of the candle that opens /)).toBeVisible();
  for (const source of ["News", "Candles", "Quote", "Guard inputs"]) {
    await expect(chain.getByRole("group", { name: `Source: ${source}` })).toBeVisible();
  }
  await expect(chain.getByRole("link", { name: "Open the backtest as JSON, in a new tab" })).toHaveAttribute(
    "href",
    /^\/api\/headline\/backtest\?token=/,
  );
  await expect(chain.getByRole("link", { name: "Open the guard inputs as JSON, in a new tab" })).toHaveAttribute(
    "href",
    /^\/api\/headline\/guard\?token=/,
  );
  // The chain takes the place of the trigger card: the replay is shown once.
  await expect(page.getByRole("region", { name: /^Replay:/ })).toBeHidden();
  expect(reads).toEqual({ backtest: 1, guard: 1 });
});
