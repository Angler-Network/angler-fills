import { expect, test, type Page } from "@playwright/test";
import { fakeQuotes } from "./support/jupiter";
import { installMockWallet, MOCK_WALLET_NAME, SIGN_TRANSACTION } from "./support/mock-wallet";
import { JUP_MINT, SOL_MINT } from "./support/recorded";

const COST_BPS = 40;
const SOL_LAMPORTS = "20000000";
const JUP_UNITS = "12500000";

/** Demo mode reads no wallet balance, so the page is given one, as the route answers it. */
async function fakeBalances(page: Page): Promise<void> {
  await page.route("**/api/swap/balance?**", (route) => {
    const mint = new URL(route.request().url()).searchParams.get("mint");
    return route.fulfill({
      json: {
        amount: mint === SOL_MINT ? SOL_LAMPORTS : mint === JUP_MINT ? JUP_UNITS : "0",
        provenance: {
          source: "Solana RPC",
          endpoint: "getBalance, getTokenAccountsByOwner",
          readAt: new Date().toISOString(),
          mode: "live",
          cacheSeconds: null,
        },
      },
    });
  });
}

async function openWithWallet(page: Page): Promise<void> {
  await installMockWallet(page, { features: [SIGN_TRANSACTION], cancelFirst: 0 });
  await fakeQuotes(page, COST_BPS);
  await fakeBalances(page);
  await page.goto("/swap");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: MOCK_WALLET_NAME }).click();
}

test("the pay field shows the balance, Max fills what the fees leave, and too much disables Swap with the reason", async ({
  page,
}) => {
  await openWithWallet(page);
  const amount = page.getByLabel("You pay");

  await expect(page.getByText("Balance 0.02 SOL")).toBeVisible();
  await page.getByRole("button", { name: "Max", exact: true }).click();
  await expect(amount).toHaveValue("0.01");

  await amount.fill("1");
  const blocked = page.getByRole("button", { name: "Not enough SOL (balance 0.02)" });
  await expect(blocked).toBeDisabled();
});

test("the flip sells the token for SOL: its balance, Max, a quote with its cost strip and the same reason when too much", async ({
  page,
}) => {
  await openWithWallet(page);
  await page.getByRole("button", { name: /^Sell .+ instead$/ }).click();

  const amount = page.getByLabel("You pay");
  await expect(page.getByText(/^Balance 12\.5 /)).toBeVisible();
  await expect(page.getByLabel("You receive")).toHaveValue(SOL_MINT);
  await page.getByRole("button", { name: "Max", exact: true }).click();
  await expect(amount).toHaveValue("12.5");
  await expect(page.getByRole("region", { name: "Cost estimate" })).toBeVisible();

  await amount.fill("13");
  await expect(page.getByRole("button", { name: /^Not enough .+ \(balance 12\.5\)$/ })).toBeDisabled();
});
