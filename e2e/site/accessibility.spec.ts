import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openArmCard } from "../support/arm-card";
import { expectChartDrawn } from "../support/chart";
import { openDetails } from "../support/details";
import { fakeQuotes } from "../support/jupiter";
import { recordedWallet } from "../support/recorded";
import { SIGNING_URL } from "../support/servers";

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
      await page.goto("/swap");
      await expectChartDrawn(page);
      await expect(page.getByRole("region", { name: "Pools" }).getByRole("table")).toBeVisible();
    },
  },
  {
    name: "spot screen with the search results open",
    open: async (page) => {
      await page.goto("/swap");
      await page.getByLabel("Search a token or pool").fill("JUP");
      await expect(
        page
          .getByRole("listbox")
          .getByRole("option", { name: /liquidity today in \d+ pools?$/ })
          .first(),
      ).toBeVisible();
    },
  },
  {
    name: "swap card with the pre-trade cost and the Am I late gauge",
    open: async (page) => {
      await fakeQuotes(page, COST_BPS);
      await page.goto("/swap");
      await page.getByLabel("You pay").fill("1");
      await openDetails(page);
      await expect(page.getByText("Median share of the move already done at this age")).toBeVisible();
    },
  },
  {
    name: "wallet picker with no wallet installed",
    open: async (page) => {
      await page.goto("/swap");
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
      // An open trade too: its details are part of the page a reader sees.
      await page
        .getByRole("table", { name: "Trades, by the time Angler read the news" })
        .locator("tbody > tr")
        .first()
        .click();
    },
  },
  {
    name: "headline orders with a replayed headline",
    open: async (page) => {
      await fakeQuotes(page, COST_BPS);
      await page.goto("/headline");
      await openArmCard(page);
      await page.getByRole("button", { name: "Replay a recorded headline" }).click();
      await expect(
        page
          .getByRole("region", { name: /^Replay:/ })
          .getByText(/Allowed|Blocked/)
          .first(),
      ).toBeVisible();
    },
  },
  {
    name: "execution report of the demo wallet",
    open: async (page) => {
      await page.goto(`/report/${recordedWallet().address}`);
      await expect(page.getByRole("region", { name: "News before your swaps" })).toBeVisible();
    },
  },
  {
    name: "transaction report of the sample swap",
    open: async (page) => {
      await page.goto("/report/tx");
      await page.getByRole("link", { name: "Try a sample" }).click();
      await expect(page.getByRole("region", { name: "Cost against the market" })).toBeVisible();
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

const fields = [
  { name: "the token search", path: "/swap", field: (page: Page) => page.getByLabel("Search a token or pool") },
  { name: "the swap amount", path: "/swap", field: (page: Page) => page.locator("#swap-amount") },
  { name: "a rule field", path: "/headline", field: (page: Page) => page.getByLabel("Minimum importance") },
];

for (const { name, path, field } of fields) {
  test(`${name} shows a focus ring when it has the focus`, async ({ page }) => {
    await page.goto(path);
    const input = field(page);
    // A disabled field takes no focus, and the page can still be settling when it loads: focus only an enabled one.
    await expect(input).toBeEnabled();
    // A text field matches :focus-visible whenever it has the focus, by key or not, so no Tab walk is needed.
    await expect(async () => {
      await input.focus();
      await expect(input).toBeFocused({ timeout: 500 });
    }).toPass();
    // The ring is an outline or a box shadow (the 4px accent ring), on the field or on the box that draws its border.
    const [ringed, boxed] = await input.evaluate((element) => {
      const hasRing = (target: Element | null) => {
        if (target === null) return false;
        const style = getComputedStyle(target);
        return style.outlineStyle !== "none" || style.boxShadow !== "none";
      };
      // The box can sit a level or two above the field (the swap amount's box holds a label row too).
      const box = element.closest(".accent-focus-box");
      return [hasRing(element), hasRing(element.parentElement) || hasRing(box)];
    });
    expect(ringed || boxed).toBe(true);
  });
}
