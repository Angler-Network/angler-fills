import Link from "next/link";
import { PROVIDERS } from "@/lib/links";
import { WalletButton } from "@/components/wallet/wallet-button";

type NavItem = { href: string; label: string };

type AppHeaderProps = {
  nav: readonly NavItem[];
};

/** On a phone the wallet button sits beside the name and the links take the second row; from sm all three share one row. */
export function AppHeader({ nav }: AppHeaderProps) {
  return (
    <header className="flex min-h-12 flex-wrap items-center gap-x-6 gap-y-1 border-b border-app-hairline bg-app-card px-4 py-1">
      {/* Not prefetched: the landing page reads the backtest, the pool and a report, and every page has this link. */}
      <Link href="/" prefetch={false} className="order-1 whitespace-nowrap text-title text-app-ink">
        Angler Fills
      </Link>
      <nav className="order-3 flex w-full gap-4 sm:order-2 sm:w-auto">
        {nav.map((item) => (
          <Link key={item.href} href={item.href} className="text-body text-app-muted hover:text-app-ink">
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="order-2 ml-auto flex items-center gap-3 whitespace-nowrap sm:order-3">
        <a
          href={PROVIDERS.coingecko.url}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden rounded-control bg-app-chip px-2 py-0.5 text-caption text-app-muted sm:inline"
        >
          Data by CoinGecko
        </a>
        <WalletButton />
      </div>
    </header>
  );
}
