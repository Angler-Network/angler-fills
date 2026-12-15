"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { PROVIDERS } from "@/lib/shared/links";
import {
  type ExampleCard,
  exampleBasisText,
  exampleResultText,
  exampleTimeText,
} from "@/lib/report/view/example-cards";
import { shortAddress } from "@/lib/solana/tokens";
import { TxCheckForm } from "../tx/tx-check-form";

type ReportEntryProps = {
  /** Wallets with swaps, from the settings, each with the report last built for it or the result the recorder read. */
  examples: readonly ExampleCard[];
  /** What the address field got when it was not an address: the field keeps it and says so. */
  invalidText: string | null;
  /** The swap signature "Check one transaction" offers to try, or null for none. */
  txSample: string | null;
};

function ExampleCards({ cards }: { cards: readonly ExampleCard[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-setting-title">Example wallets</h2>
      <ul className="grid gap-3 md:grid-cols-3">
        {cards.map(({ address, name, result }) => (
          <li key={address}>
            <Link
              href={`/report/${address}`}
              className="flex h-full flex-col gap-1 rounded-inset bg-app-chip p-3 text-app-ink"
            >
              <span className="text-control text-app-muted">{name}</span>
              <span className="text-metric-lg tabular-nums">
                {result === null ? "Open the report" : exampleResultText(result)}
              </span>
              {result !== null && <span className="text-caption text-app-muted">{exampleBasisText(result)}</span>}
              <span className="font-mono text-caption text-app-faint" title={address}>
                {shortAddress(address)}
                {result !== null && <span className="font-sans"> · {exampleTimeText(result)}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {cards.some(({ result }) => result !== null) && (
        <p className="text-caption text-app-faint">
          Results are computed by this app from{" "}
          <a href={PROVIDERS.coingecko.url} className="underline underline-offset-2">
            CoinGecko
          </a>{" "}
          wallet trades and pool prices at the time shown. A click opens the report with today&apos;s data.
        </p>
      )}
    </div>
  );
}

/**
 * The report of a wallet: a pasted address opens it (the form is a plain GET, so it works before the page has loaded),
 * so does the connected wallet, and the example wallets link to theirs.
 */
export function ReportEntry({ examples, invalidText, txSample }: ReportEntryProps) {
  const { address } = useSolanaWallet();
  const router = useRouter();

  useEffect(() => {
    if (address) router.replace(`/report/${address}`);
  }, [address, router]);

  return (
    <section className="flex flex-col gap-3 rounded-card border border-app-hairline bg-app-card shadow-card p-4">
      <h1 className="text-setting-title">Execution report</h1>
      <p className="text-control text-app-muted">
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
          className="h-10 min-w-0 flex-1 rounded-inset border border-app-field-border bg-app-field px-3 font-mono text-control text-app-ink accent-focus placeholder:font-sans placeholder:text-app-faint"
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
      {examples.length > 0 && <ExampleCards cards={examples} />}
      <div className="flex flex-col gap-2">
        <h2 className="text-setting-title">Check one transaction</h2>
        <p className="text-control text-app-muted">
          Or paste one swap&apos;s signature to see what it paid and received against the market price at that minute.
        </p>
        <TxCheckForm invalidText={null} sample={txSample} />
      </div>
    </section>
  );
}
