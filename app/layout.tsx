import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavIconSprite } from "@/components/layout/nav-icon-sprite";
import { SolanaWalletProvider } from "@/hooks/use-solana-wallet";
import "./globals.css";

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
    <html lang="en">
      <body className="min-h-screen font-sans antialiased max-lg:pb-[calc(3.5rem+env(safe-area-inset-bottom))]">
        <NavIconSprite />
        <SolanaWalletProvider>
          <div className="flex min-h-screen">
            <AppSidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <AppHeader />
              <main className="mx-auto w-full max-w-[100rem] p-4">{children}</main>
            </div>
          </div>
          <MobileNav />
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
