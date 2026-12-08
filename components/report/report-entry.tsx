"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { shortAddress } from "@/lib/solana/tokens";

type ReportEntryProps = {
  /** Wallets with swaps, from the settings. */
  examples: readonly string[];
  /** What the address field got when it was not an address: the field keeps it and says so. */
  invalidText: string | null;
};

/**
 * The report of a wallet: a pasted address opens it (the form is a plain GET, so it works before the page has loaded),
 * so does the connected wallet, and the example wallets link to theirs.
 */
export function ReportEntry({ examples, invalidText }: ReportEntryProps) {
  const { address } = useSolanaWallet();
  const router = useRouter();

  useEffect(() => {
    if (address) router.replace(`/report/${address}`);
  }, [address, router]);

  return (
    <section className="flex flex-col gap-3 rounded-card bg-app-card p-4">
      <h1 className="text-title">Execution report</h1>
      <p className="text-body text-app-muted">
        {address
          ? "Opening your report."
          : "Connect a wallet, or paste any Solana address, to see what its swaps cost."}
      </p>
      <form method="get" action="/report" className="flex max-w-xl flex-wrap gap-2">
        <label htmlFor="report-address" className="sr-only">
          Solana address
        </label>
        <input
          id="report-address"
          name="address"
          type="text"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste a Solana address"
          defaultValue={invalidText ?? ""}
          aria-invalid={invalidText !== null}
          aria-describedby={invalidText === null ? undefined : "report-address-error"}
          className="h-10 min-w-0 flex-1 rounded-inset border border-app-field-border bg-app-field px-3 font-mono text-body text-app-ink outline-hidden placeholder:font-sans placeholder:text-app-faint"
        />
        <Button type="submit" variant="primary">
          Show report
        </Button>
      </form>
      {invalidText !== null && (
        <div id="report-address-error">
          <Notice tone="error">
            This is not a Solana address. Paste the address of a wallet, 32 to 44 characters.
          </Notice>
        </div>
      )}
      {examples.length > 0 && (
        <div className="text-body text-app-muted">
          Example wallets:{" "}
          {examples.map((example, index) => (
            <span key={example}>
              {index > 0 && ", "}
              <Link
                href={`/report/${example}`}
                title={example}
                className="font-mono text-app-ink underline underline-offset-2"
              >
                {shortAddress(example)}
              </Link>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
