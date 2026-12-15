import { getBase58Decoder } from "@solana/kit";
import { expect, test, type Page, type Request, type Route } from "@playwright/test";
import { unsignedTransaction } from "@/tests/support/signed-transaction";
import { fakeBalances } from "../support/balance";
import { quoteAnswer, quoteAtCost } from "../support/jupiter";
import {
  installMockWallet,
  MOCK_WALLET_ADDRESS,
  MOCK_WALLET_NAME,
  promptCount,
  SIGN_AND_SEND_TRANSACTION,
  SIGN_TRANSACTION,
  SIGNATURE_BYTES,
  USER_REJECTED,
  type MockWalletOptions,
} from "../support/mock-wallet";
import { JUP_MINT, SOL_MINT } from "../support/recorded";
import { savePageScreenshot } from "../support/screenshot";

// This spec runs against the server of the "signing" project: not in demo mode, so the swap button works. The page
// fakes every /api route the swap uses (page.route), and the server has no way to reach an upstream.
const SHORT_ADDRESS = `${MOCK_WALLET_ADDRESS.slice(0, 4)}…${MOCK_WALLET_ADDRESS.slice(-4)}`;
const PAY_AMOUNT = "1";
const LAMPORTS = "1000000000";
const WALLET_LAMPORTS = "5000000000";
const COST_BPS = 40;
const SIGNATURE = getBase58Decoder().decode(Uint8Array.from(SIGNATURE_BYTES));
const SHORT_SIGNATURE = `${SIGNATURE.slice(0, 4)}…${SIGNATURE.slice(-4)}`;
const SIGNATURE_BYTE_COUNT = SIGNATURE_BYTES.length;

const CANCELLED = "You cancelled in your wallet. Nothing was signed or sent.";
const bothFeatures = [SIGN_TRANSACTION, SIGN_AND_SEND_TRANSACTION] as const;
const signOnly = [SIGN_TRANSACTION] as const;

type SendAnswer = "accepted" | "network-down" | "refused";
const REFUSAL = "Transaction simulation failed: custom program error 0x1771.";

type Swapped = { built: Buffer; sent: Request[]; confirmed: Request[] };

/**
 * Fakes what the swap card asks the server for. `sent` collects the requests that reached /api/swap/send (a wallet that
 * only signs), `confirmed` those that reached /api/swap/confirm (a wallet that sent the swap itself).
 */
async function fakeSwapApi(page: Page, send: SendAnswer): Promise<Swapped> {
  const built = Buffer.from(await unsignedTransaction(), "base64");
  const sent: Request[] = [];
  const confirmed: Request[] = [];
  await page.route("**/api/swap/quote?**", (route) =>
    route.fulfill({
      json: quoteAnswer(quoteAtCost({ inputMint: SOL_MINT, outputMint: JUP_MINT, amount: LAMPORTS }, COST_BPS)),
    }),
  );
  await page.route("**/api/swap/transaction", (route) =>
    route.fulfill({
      json: { transaction: built.toString("base64"), lastValidBlockHeight: 123_456, sendTimeoutSeconds: 30 },
    }),
  );
  const answer = (route: Route) => {
    if (send === "network-down") return route.abort("connectionreset");
    if (send === "refused") return route.fulfill({ status: 422, json: { error: "swap_failed", message: REFUSAL } });
    return route.fulfill({ json: { signature: SIGNATURE } });
  };
  await page.route("**/api/swap/send", (route) => {
    sent.push(route.request());
    return answer(route);
  });
  await page.route("**/api/swap/confirm", (route) => {
    confirmed.push(route.request());
    return answer(route);
  });
  return { built, sent, confirmed };
}

/** Prices, pool liquidity, the gauge, the pools and the wallet's report are not what these flows are about. The wallet holds enough SOL for them. */
async function blockMarketData(page: Page): Promise<void> {
  await fakeBalances(page, { [SOL_MINT]: WALLET_LAMPORTS });
  await page.route(/\/api\/(pretrade|gauge|spot|report)[/?]/, (route) =>
    route.fulfill({ status: 503, json: { error: "upstream_failed", message: "Not available in this test." } }),
  );
}

async function connectWallet(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: MOCK_WALLET_NAME }).click();
  await expect(page.getByText(SHORT_ADDRESS)).toBeVisible();
}

/** Opens the spot screen with the wallet connected and a quote for one SOL loaded. */
async function openWithQuote(page: Page, wallet: MockWalletOptions, send: SendAnswer): Promise<Swapped> {
  await installMockWallet(page, wallet);
  await blockMarketData(page);
  const swapped = await fakeSwapApi(page, send);
  await page.goto(`/swap?token=${JUP_MINT}`);
  await connectWallet(page);
  await page.getByLabel("You pay").fill(PAY_AMOUNT);
  await expect(page.getByText("You receive", { exact: true })).toBeVisible();
  return swapped;
}

const swapButton = (page: Page) => page.getByRole("button", { name: "Swap", exact: true });

test("the report page opens the report of a pasted address, says so when it is none, and links to the example wallets", async ({
  page,
}) => {
  await blockMarketData(page);
  await page.goto("/report");
  const field = page.getByRole("textbox", { name: "Solana address" });
  const show = page.getByRole("button", { name: "Show report" });

  await field.fill("not-an-address");
  await show.click();
  await expect(page.getByRole("alert").filter({ hasText: "not a Solana address" })).toBeVisible();
  await expect(field).toHaveValue("not-an-address");

  const [example] = await page.getByRole("link", { name: / on \d+ swaps?/ }).all();
  expect(example).toBeDefined();
  await field.fill(`  ${MOCK_WALLET_ADDRESS}  `);
  await show.click();
  await expect(page).toHaveURL(new RegExp(`/report/${MOCK_WALLET_ADDRESS}$`));
});

test("a wallet connects, its address shows, and Disconnect takes it away", async ({ page }) => {
  await installMockWallet(page, { features: bothFeatures, cancelFirst: 0 });
  await blockMarketData(page);
  await page.goto("/swap");
  await expect(swapButton(page)).toBeDisabled();

  await connectWallet(page);
  await savePageScreenshot(page, "wallet-connected");

  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await expect(page.getByText(SHORT_ADDRESS)).toHaveCount(0);
});

test("a wallet that signs and sends sends the swap itself and the server only reads its signature", async ({
  page,
}) => {
  const { sent, confirmed } = await openWithQuote(page, { features: bothFeatures, cancelFirst: 0 }, "accepted");
  await swapButton(page).click();

  const result = page.getByText(/^Swap sent\./);
  await expect(result).toContainText(`Signature ${SHORT_SIGNATURE}`);
  await expect(result.getByRole("link", { name: SHORT_SIGNATURE })).toHaveAttribute("href", new RegExp(SIGNATURE));
  await expect(page.getByLabel("You pay")).toHaveValue("");
  expect(await promptCount(page)).toBe(1);

  expect(sent).toHaveLength(0);
  expect(confirmed).toHaveLength(1);
  expect(confirmed[0]?.postDataJSON()).toEqual({ signature: SIGNATURE, lastValidBlockHeight: 123_456 });
  await savePageScreenshot(page, "swap-sent");
});

test("a wallet that only signs sends the swap through the server, which gets the signed bytes unchanged", async ({
  page,
}) => {
  const { built, sent, confirmed } = await openWithQuote(page, { features: signOnly, cancelFirst: 0 }, "accepted");
  await swapButton(page).click();

  await expect(page.getByText(/^Swap sent\./)).toContainText(`Signature ${SHORT_SIGNATURE}`);
  expect(await promptCount(page)).toBe(1);
  expect(confirmed).toHaveLength(0);

  expect(sent).toHaveLength(1);
  const body = (sent[0]?.postDataJSON() ?? {}) as { transaction: string; lastValidBlockHeight: number };
  const relayed = Buffer.from(body.transaction, "base64");
  const expected = Buffer.from(built);
  expected.set(SIGNATURE_BYTES, 1);
  expect(relayed.equals(expected)).toBe(true);
  expect(relayed.subarray(1 + SIGNATURE_BYTE_COUNT).equals(built.subarray(1 + SIGNATURE_BYTE_COUNT))).toBe(true);
  expect(body.lastValidBlockHeight).toBe(123_456);
});

const sendFailures = [
  {
    name: "the server cannot be reached",
    send: "network-down",
    message: /may have been sent\. Check the signature before you try again\./,
  },
  { name: "the server refuses the swap", send: "refused", message: new RegExp(REFUSAL.replaceAll(".", "\\.")) },
] as const;

const wallets = [
  { kind: "signs and sends", features: bothFeatures },
  { kind: "only signs", features: signOnly },
] as const;

for (const { kind, features } of wallets) {
  for (const { name, send, message } of sendFailures) {
    test(`with a wallet that ${kind}, when ${name}, the page names the signature to check`, async ({ page }) => {
      await openWithQuote(page, { features, cancelFirst: 0 }, send);
      await swapButton(page).click();

      const alert = page.getByRole("alert").filter({ hasText: "Signature" });
      await expect(alert).toContainText(message);
      await expect(alert.getByRole("link", { name: SHORT_SIGNATURE })).toHaveAttribute("href", new RegExp(SIGNATURE));
      await expect(page.getByText(/^Swap sent\./)).toHaveCount(0);
    });
  }
}

test("cancelling the wallet prompt says nothing was signed or sent, shows no signature, sends nothing and leaves the swap ready to try again", async ({
  page,
}) => {
  const { sent, confirmed } = await openWithQuote(page, { features: bothFeatures, cancelFirst: 1 }, "accepted");
  await swapButton(page).click();

  await expect(page.getByRole("alert").filter({ hasText: CANCELLED })).toHaveText(CANCELLED);
  await expect(page.getByText(USER_REJECTED)).toHaveCount(0);
  await expect(page.getByText("Signature", { exact: false })).toHaveCount(0);
  expect(sent).toHaveLength(0);
  expect(confirmed).toHaveLength(0);
  expect(await promptCount(page)).toBe(1);
  await savePageScreenshot(page, "swap-cancelled");

  await expect(swapButton(page)).toBeEnabled();
  await swapButton(page).click();
  await expect(page.getByText(/^Swap sent\./)).toBeVisible();
  expect(await promptCount(page)).toBe(2);
  expect(sent).toHaveLength(0);
  expect(confirmed).toHaveLength(1);
});
