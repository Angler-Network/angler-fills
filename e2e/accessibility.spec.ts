import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectChartDrawn } from "./support/chart";
import { fakeQuotes } from "./support/jupiter";
import { recordedWallet } from "./support/recorded";
import { SIGNING_URL } from "./support/servers";

const IMPACTS = new Set(["serious", "critical"]);
const COST_BPS = 40;
const MAX_TARGETS = 3;
/** The chart widget's own log-scale button: its title ("Logarithmic scale") does not contain its visible text ("log"). A fix belongs in @angler-network/charts; drop this line when a release has it. */
const CHART_LOG_BUTTON = 'button[title="Logarithmic scale"]';

type PageUnderTest = {
  name: string;
  /** Opens the page and waits until what it shows is there. */
  open: (page: Page) => Promise<void>;
};

const pages: PageUnderTest[] = [
  {
    name: "spot screen with the chart and the pools",
    open: async (page) => {
      await page.goto("/");
      await expectChartDrawn(page);
      await expect(page.getByRole("region", { name: "Pools" }).getByRole("table")).toBeVisible();
    },
  },
  {
    name: "spot screen with the search results open",
    open: async (page) => {
      await page.goto("/");
      await page.getByLabel("Search a token or pool").fill("JUP");
      await expect(
        page
          .getByRole("listbox")
          .getByRole("option", { name: /liquidity$/ })
          .first(),
      ).toBeVisible();
    },
  },
  {
    name: "swap card with the pre-trade cost and the Am I late gauge",
    open: async (page) => {
      await fakeQuotes(page, COST_BPS);
      await page.goto("/");
      await page.getByLabel("You pay").fill("1");
      await expect(page.getByText("Median share of the move already done at this age")).toBeVisible();
    },
  },
  {
    name: "wallet picker with no wallet installed",
    open: async (page) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Connect wallet" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "headline orders with a backtest result",
    open: async (page) => {
      await page.goto("/headline");
      await page.getByRole("button", { name: "Run backtest" }).click();
      await expect(page.getByRole("region", { name: "Backtest result" }).locator("tbody tr").first()).toBeVisible();
    },
  },
  {
    name: "headline orders with a replayed headline",
    open: async (page) => {
      await fakeQuotes(page, COST_BPS);
      await page.goto("/headline");
      await page.getByRole("button", { name: "Replay a recorded headline" }).click();
      await expect(
        page
          .getByRole("region", { name: /^Trigger:/ })
          .getByText(/guard/i)
          .first(),
      ).toBeVisible();
    },
  },
  {
    name: "execution report of the demo wallet",
    open: async (page) => {
      await page.goto(`/report/${recordedWallet().address}`);
      await expect(page.getByRole("table", { name: "Latency tax by swap" })).toBeVisible();
    },
  },
  {
    name: "execution report asking for a wallet",
    open: async (page) => {
      await page.goto(`${SIGNING_URL}/report`);
      await expect(page.getByRole("main")).not.toBeEmpty();
    },
  },
];

for (const { name, open } of pages) {
  test(`${name} has no serious or critical accessibility violation`, async ({ page }) => {
    await open(page);

    const { violations } = await new AxeBuilder({ page }).exclude(CHART_LOG_BUTTON).analyze();
    const blocking = violations
      .filter((violation) => IMPACTS.has(violation.impact ?? ""))
      .map((violation) => {
        const targets = violation.nodes.slice(0, MAX_TARGETS).map((node) => node.target.join(" "));
        return `${violation.id} (${violation.impact}) on ${violation.nodes.length} elements: ${targets.join(" | ")}`;
      });

    expect(blocking).toEqual([]);
  });
}
