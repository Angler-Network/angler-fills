import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { GithubButton, GithubStars } from "@/components/layout/github-button";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ThemeScript } from "@/components/layout/theme-script";
import { NavIconSprite } from "@/components/layout/nav-icon-sprite";
import { TickerTape } from "@/components/layout/ticker-tape";
import { Suspense } from "react";
import { SolanaWalletProvider } from "@/hooks/use-solana-wallet";
import "./globals.css";

/** Addresses, mints and transaction ids: the mono face of Angler's apps. Sora stays the face of every figure. */
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono-code", display: "swap" });

const TITLE = "Angler Fills";
const DESCRIPTION = "Trade the headline. Keep the move. News-triggered orders for Solana with a cost guard.";

// Phantom shows the Open Graph title, or the title when there is none, and the apple touch icon, or the favicon, in its approval dialogs.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: TITLE, type: "website" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script sets `data-theme` before React hydrates, so the attribute differs from the server's on purpose.
    <html lang="en" className={mono.variable} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-screen font-sans antialiased max-lg:pb-[calc(3.5rem+env(safe-area-inset-bottom))]">
        <NavIconSprite />
        <SolanaWalletProvider>
          <div className="flex min-h-screen flex-col">
            <AppHeader
              github={
                <Suspense fallback={<GithubButton stars={null} />}>
                  <GithubStars />
                </Suspense>
              }
            />
            <main className="mx-auto w-full max-w-[100rem] flex-1 p-4">{children}</main>
            <Suspense fallback={null}>
              <SiteFooter />
            </Suspense>
            {/* The tape reads its prices on its own, so a page never waits for it. */}
            <Suspense fallback={null}>
              <TickerTape />
            </Suspense>
          </div>
          <MobileNav />
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
