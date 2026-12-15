"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PROVIDERS } from "@/lib/shared/links";
import { WalletButton } from "@/components/wallet/wallet-button";
import { BrandMark } from "./brand-mark";
import { isActive, NAV } from "./nav-items";

/** A top bar item, as Angler Trade draws it: an icon and a 13px label, lifted onto the card tone when open. */
function itemClass(active: boolean): string {
  return `accent-focus inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium transition-colors ${
    active
      ? "bg-app-card text-app-ink shadow-[0_2px_8px_rgba(19,35,58,0.08)]"
      : "text-app-muted hover:bg-app-card/60 hover:text-app-ink"
  }`;
}

/**
 * The top bar of Angler Trade: the mark and the name, the screens with their icons, then data attribution and the
 * repository button and the wallet after a hairline. Below `lg` the screens move to the tab bar at the foot of the page.
 * `github` is the repository button, read on the server.
 */
export function AppHeader({ github }: { github: ReactNode }) {
  const pathname = usePathname() ?? "";
  // Opaque: a light control scrolled under a see-through bar took the contrast of its muted text below the minimum.
  // `surface-chrome` only tints it, so `bg-app-panel` keeps it opaque.
  return (
    <header
      data-sticky-bar="top"
      className="surface-chrome sticky top-0 z-20 flex h-14 shrink-0 lg:h-16 items-center gap-3 border-b border-app-hairline bg-app-panel px-3 sm:px-4"
    >
      {/* Not prefetched: the landing page reads the backtest, the pool and a report, and every page has this link. */}
      <Link
        href="/"
        prefetch={false}
        className="accent-focus flex shrink-0 items-center gap-2 rounded-control pr-1 whitespace-nowrap text-[15px] font-semibold text-app-ink"
      >
        <BrandMark size={24} />
        <span>
          Angler <span className="text-app-muted">Fills</span>
        </span>
      </Link>
      <span aria-hidden className="mx-1 hidden h-5 w-px bg-app-hairline lg:block" />
      <nav aria-label="Screens" className="hidden items-center gap-0.5 lg:flex">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
              <Icon className={`size-[18px] ${active ? "text-app-accent" : ""}`} active={active} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-3 lg:border-l lg:border-app-hairline lg:pl-3">
        <a
          href={PROVIDERS.coingecko.url}
          target="_blank"
          rel="noopener noreferrer"
          className="accent-focus hidden rounded-chip text-label text-app-muted hover:text-app-ink sm:inline"
        >
          Data by CoinGecko
        </a>
        {github}
        <WalletButton />
      </div>
    </header>
  );
}
