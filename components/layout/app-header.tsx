import Link from "next/link";
import { PROVIDERS } from "@/lib/links";
import { WalletButton } from "@/components/wallet/wallet-button";

type NavItem = { href: string; label: string };

type AppHeaderProps = {
  nav: readonly NavItem[];
};

/** The Angler mark, as drawn by the brand files: the light one on the dark theme, the dark one on the light theme. */
function AnglerMark() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 2 kB vector, nothing for the image optimiser to do */}
      <img src="/brand/angler-mark-light.svg" alt="" width={24} height={24} className="size-6 light-scheme:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
      <img
        src="/brand/angler-mark-dark.svg"
        alt=""
        width={24}
        height={24}
        className="hidden size-6 light-scheme:block"
      />
    </>
  );
}

/** On a phone the wallet button sits beside the name and the links take the second row; from sm all three share one row. */
export function AppHeader({ nav }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1 border-b border-app-hairline bg-app-panel/90 px-4 py-2 backdrop-blur md:px-6">
      {/* Not prefetched: the landing page reads the backtest, the pool and a report, and every page has this link. */}
      <Link
        href="/"
        prefetch={false}
        className="accent-focus order-1 flex items-center gap-2 rounded-control whitespace-nowrap text-title font-semibold text-app-ink"
      >
        <AnglerMark />
        <span>
          Angler <span className="text-app-ink/60">Fills</span>
        </span>
      </Link>
      <nav className="order-3 flex w-full gap-4 sm:order-2 sm:w-auto">
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="accent-focus rounded-control text-body font-medium text-app-muted transition-colors duration-150 hover:text-app-ink"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="order-2 ml-auto flex items-center gap-3 whitespace-nowrap sm:order-3">
        <a
          href={PROVIDERS.coingecko.url}
          target="_blank"
          rel="noopener noreferrer"
          className="accent-focus hidden rounded-chip text-caption text-app-muted hover:text-app-ink sm:inline"
        >
          Data by CoinGecko
        </a>
        <WalletButton />
      </div>
    </header>
  );
}
