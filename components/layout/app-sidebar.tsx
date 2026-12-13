"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "./brand-mark";
import { isActive, NAV } from "./nav-items";

/** The rail item, as the Angler terminal draws it: an accent tint and a 3px edge on the open page. */
function navItemClass(active: boolean): string {
  return `accent-focus relative flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-center text-[11px] leading-tight transition-colors ${
    active
      ? "bg-app-accent/15 text-app-ink shadow-[inset_0_0_0_1px_rgb(var(--app-accent)/0.35)] before:absolute before:-left-1.5 before:top-1/4 before:bottom-1/4 before:w-[3px] before:rounded-r-full before:bg-app-accent"
      : "text-app-muted hover:bg-app-card/60 hover:text-app-ink"
  }`;
}

/** The rail from a laptop up: the Angler mark, then the three screens. Below `lg` the tab bar takes its place. */
export function AppSidebar() {
  const pathname = usePathname();
  return (
    <aside className="surface-chrome sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col overflow-y-auto border-r border-app-hairline px-1.5 pt-4 pb-8 lg:flex">
      {/* Not prefetched: the landing page reads the backtest, the pool and a report, and every page has this link. */}
      <Link
        href="/"
        prefetch={false}
        aria-label="Angler Fills, home"
        className="accent-focus mb-6 flex justify-center rounded-xl"
      >
        <BrandMark size={30} />
      </Link>
      <nav aria-label="Screens" className="flex flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              title={label}
              aria-current={active ? "page" : undefined}
              className={navItemClass(active)}
            >
              <Icon className={`size-[22px] transition-colors ${active ? "text-app-accent" : ""}`} active={active} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
