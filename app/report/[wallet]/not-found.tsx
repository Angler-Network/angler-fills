import { SearchX } from "lucide-react";
import Link from "next/link";
import { StateFrame } from "@/components/ui/state-frame";

/** A report link whose wallet is no Solana address: the state frame, and the way to paste one. */
export default function NotAWallet() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <StateFrame
        icon={SearchX}
        title="Not a wallet address"
        tone="danger"
        role="alert"
        heading="h1"
        action={
          <Link
            href="/report"
            className="accent-focus inline-flex h-10 items-center rounded-control border border-app-hairline-strong bg-app-chip px-4 text-control font-semibold text-app-ink hover:bg-app-selected"
          >
            Back to the report page
          </Link>
        }
      >
        This is not a Solana address. Check the address in the link.
      </StateFrame>
    </div>
  );
}
