import { NewsIcon, type NavIcon, PortfolioIcon, SwapIcon } from "./nav-icons";

export type NavItem = { href: string; label: string; icon: NavIcon };

/** The three screens of the app, in the rail from a laptop up and in the tab bar below it. */
export const NAV: readonly NavItem[] = [
  { href: "/headline", label: "Headline Orders", icon: NewsIcon },
  { href: "/swap", label: "Swap", icon: SwapIcon },
  { href: "/report", label: "My fills", icon: PortfolioIcon },
];

/** The item of the open page: a path under it counts (the report of a wallet is under /report). */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
