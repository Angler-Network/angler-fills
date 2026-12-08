import Link from "next/link";
import { WalletButton } from "@/components/wallet/wallet-button";

type NavItem = { href: string; label: string };

type AppHeaderProps = {
  nav: readonly NavItem[];
};

export function AppHeader({ nav }: AppHeaderProps) {
  return (
    <header className="flex min-h-12 flex-wrap items-center gap-x-6 gap-y-1 border-b border-app-hairline bg-app-card px-4 py-1">
      <Link href="/" className="whitespace-nowrap text-title text-app-ink">
        Angler Fills
      </Link>
      <nav className="flex gap-4">
        {nav.map((item) => (
          <Link key={item.href} href={item.href} className="text-body text-app-muted hover:text-app-ink">
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto whitespace-nowrap">
        <WalletButton />
      </div>
    </header>
  );
}
