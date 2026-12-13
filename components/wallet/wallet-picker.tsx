import Link from "next/link";
import { WALLET_DOWNLOADS } from "@/lib/links";

type WalletChoice = {
  name: string;
  icon: string;
};

type WalletPickerProps = {
  wallets: readonly WalletChoice[];
  pendingName: string | null;
  error: string | null;
  onSelect: (name: string) => void;
  onClose: () => void;
};

export function WalletPicker({ wallets, pendingName, error, onSelect, onClose }: WalletPickerProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="presentation"
      onClick={onClose}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-picker-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm whitespace-normal rounded-card border border-app-hairline-strong bg-app-dialog p-4"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="wallet-picker-title" className="text-setting-title text-app-ink">
            Connect a Solana wallet
          </h2>
          <button type="button" onClick={onClose} className="text-control text-app-faint hover:text-app-ink" autoFocus>
            Close
          </button>
        </div>
        {wallets.length === 0 ? (
          <div className="flex min-w-0 flex-col gap-3 text-control text-app-muted">
            <p>
              No Solana wallet found. Install{" "}
              {WALLET_DOWNLOADS.map((wallet, index) => (
                <span key={wallet.name}>
                  {index > 0 && (index === WALLET_DOWNLOADS.length - 1 ? " or " : ", ")}
                  <a
                    href={wallet.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-app-ink underline underline-offset-2"
                  >
                    {wallet.name}
                  </a>
                </span>
              ))}
              , then reload this page.
            </p>
            <p>
              You can look at an example wallet without one:{" "}
              <Link href="/report" onClick={onClose} className="text-app-ink underline underline-offset-2">
                open the example report
              </Link>
              .
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {wallets.map((wallet) => (
              <li key={wallet.name}>
                <button
                  type="button"
                  disabled={pendingName !== null}
                  onClick={() => onSelect(wallet.name)}
                  className="flex w-full items-center gap-3 rounded-inset border border-app-hairline bg-app-chip px-3 py-2 text-left text-control text-app-ink hover:border-app-hairline-strong disabled:opacity-50"
                >
                  {/* Wallet icons are data URIs supplied by the wallet itself. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={wallet.icon} alt="" className="size-6 rounded-control" />
                  <span className="flex-1">{wallet.name}</span>
                  {pendingName === wallet.name && <span className="text-caption text-app-faint">Connecting…</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-3 text-control text-app-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
