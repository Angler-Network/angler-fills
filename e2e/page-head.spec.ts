import { expect, test } from "@playwright/test";
import { recordedWallet, USDC_MINT } from "./support/recorded";

const wallet = recordedWallet().address;

const PAGES = [
  {
    name: "the landing page",
    path: "/",
    title: /^Angler Fills: Trade the headline\. Keep the move\.$/,
    canonical: "/",
  },
  {
    name: "Headline Orders",
    path: "/headline",
    title: /^Headline Orders: backtest a news rule on Solana$/,
    canonical: "/headline",
  },
  { name: "the swap page", path: "/swap", title: /^Swap \S+ with the cost shown first$/, canonical: /^\/swap\?token=/ },
  {
    name: "a swap of USDC",
    path: `/swap?token=${USDC_MINT}`,
    title: /^Swap USDC with the cost shown first$/,
    canonical: `/swap?token=${USDC_MINT}`,
  },
  { name: "the report entry", path: "/report", title: /^My fills: /, canonical: "/report" },
  {
    name: "a wallet report",
    path: `/report/${wallet}`,
    title: /^Execution report for \S+…\S+/,
    canonical: `/report/${wallet}`,
  },
];

for (const { name, path, title, canonical } of PAGES) {
  test(`${name} has its own title, description, canonical link and a preview image that draws`, async ({
    page,
    request,
  }) => {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    const meta = (selector: string) => page.locator(selector).first().getAttribute("content");
    expect(await meta('meta[name="description"]')).toMatch(/\S{20,}/);
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    const href = await page.locator('link[rel="canonical"]').getAttribute("href");
    const { pathname, search } = new URL(href ?? "");
    expect(`${pathname}${search}`).toMatch(
      typeof canonical === "string" ? new RegExp(`^${canonical.replace(/[?.]/g, "\\$&")}$`) : canonical,
    );

    const image = new URL((await meta('meta[property="og:image"]')) ?? "");
    const drawn = await request.get(`${image.pathname}${image.search}`);
    expect(drawn.status()).toBe(200);
    expect(drawn.headers()["content-type"]).toBe("image/png");
  });
}
