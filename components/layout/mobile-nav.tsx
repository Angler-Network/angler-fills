"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV } from "./nav-items";

/** The tab bar on phones and tablets, as the Angler terminal draws it. Hidden from `lg` up, where the rail takes over. */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      data-sticky-bar="bottom"
      aria-label="Screens"
      className="surface-chrome fixed inset-x-0 bottom-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-bottom))] items-stretch border-t border-app-hairline bg-app-panel/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`accent-focus flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${active ? "text-app-ink" : "text-app-muted"}`}
          >
            <Icon className={`size-[22px] transition-colors ${active ? "text-app-accent" : ""}`} active={active} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
