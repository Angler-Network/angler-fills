import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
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

const NAV = [
  { href: "/headline", label: "Headline Orders" },
  { href: "/swap", label: "Swap" },
  { href: "/report", label: "My fills" },
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <SolanaWalletProvider>
          <AppHeader nav={NAV} />
          <main className="mx-auto max-w-[100rem] p-4">{children}</main>
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
