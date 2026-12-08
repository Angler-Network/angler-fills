import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { SolanaWalletProvider } from "@/hooks/use-solana-wallet";
import "./globals.css";

export const metadata: Metadata = {
  title: "Angler Fills",
  description: "See what your Solana swaps really cost you.",
};

const NAV = [
  { href: "/", label: "Spot" },
  { href: "/headline", label: "Headline Orders" },
  { href: "/report", label: "Execution report" },
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <SolanaWalletProvider>
          <AppHeader nav={NAV} />
          <main className="mx-auto max-w-7xl p-4">{children}</main>
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
