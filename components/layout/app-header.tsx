import Link from "next/link";
import { PROVIDERS } from "@/lib/links";
import { WalletButton } from "@/components/wallet/wallet-button";
import { BrandMark } from "./brand-mark";

/**
 * The top bar, as the Angler terminal draws it: 56px of chrome over the page. The mark sits here below `lg`, where the
 * rail is hidden; the wordmark is always there. Data attribution and the wallet sit on the right.
 */
export function AppHeader() {
  return (
    <header className="surface-chrome sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-app-hairline bg-app-panel/90 px-3 backdrop-blur sm:px-4">
      {/* Not prefetched: the landing page reads the backtest, the pool and a report, and every page has this link. */}
      <Link
        href="/"
        prefetch={false}
        className="accent-focus flex items-center gap-2 rounded-control whitespace-nowrap text-setting-title text-app-ink"
      >
        <span className="lg:hidden">
          <BrandMark size={28} />
        </span>
        <span>
          Angler <span className="text-app-muted">Fills</span>
        </span>
      </Link>
      <div className="ml-auto flex shrink-0 items-center gap-3 lg:border-l lg:border-app-hairline lg:pl-3">
        <a
          href={PROVIDERS.coingecko.url}
          target="_blank"
          rel="noopener noreferrer"
          className="accent-focus hidden rounded-chip text-label text-app-muted hover:text-app-ink sm:inline"
        >
          Data by CoinGecko
        </a>
        <WalletButton />
      </div>
    </header>
  );
}
