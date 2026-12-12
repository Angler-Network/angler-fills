import type { Page } from "@playwright/test";

/** Answers /api/swap/balance in the browser: no RPC call, and a token not listed holds nothing. */
export async function fakeBalances(page: Page, units: Readonly<Record<string, string>>): Promise<void> {
  await page.route("**/api/swap/balance?**", (route) => {
    const mint = new URL(route.request().url()).searchParams.get("mint") ?? "";
    return route.fulfill({
      json: {
        amount: units[mint] ?? "0",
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
