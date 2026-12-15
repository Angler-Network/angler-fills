"use client";

import { useSyncExternalStore } from "react";
import { formatRate, formatTokenAmount } from "@/lib/shared/format";
import { StatTile } from "../../ui/stat-tile";
import { compareRealized, readExpected } from "@/lib/swap/quote/expected-record";

const COLUMNS = 8;
const noSubscription = () => () => undefined;

type SwapFacts = {
  signature: string;
  sold: { address: string; amount: string };
  bought: { address: string; amount: string };
  /** The fee the transaction paid, in lamports. */
  feeLamports: number;
};

type Result = NonNullable<ReturnType<typeof compareRealized>>;

/** "quoted 15.967818 JUP, received 15.9457 JUP": the landing, in the output token. */
function landingText(result: Result, symbol: string): string {
  return `Quoted ${formatTokenAmount(result.quotedOut, symbol)}, received ${formatTokenAmount(result.received, symbol)}: ${formatRate(result.landingBps)} of the difference`;
}

/** The comparison for a swap made in this app, in this browser; null for any other swap. */
function useComparison({ signature, sold, bought, feeLamports }: SwapFacts) {
  const stored = useSyncExternalStore(
    noSubscription,
    () => JSON.stringify(readExpected(signature)),
    () => "null",
  );
  const record = JSON.parse(stored) as ReturnType<typeof readExpected>;
  if (record === null || record.inputMint !== sold.address || record.outputMint !== bought.address) return null;
  return compareRealized(record, { soldAmount: sold.amount, boughtAmount: bought.amount, feeLamports });
}

function ComparisonText({ result }: { result: NonNullable<ReturnType<typeof useComparison>> }) {
  return (
    <>
      <span className="font-medium text-app-ink">Made in this app.</span> Expected {formatRate(result.expectedBps)} all
      in on the swap card; realized {formatRate(result.realizedBps)} against the same arrival mid; difference{" "}
      {formatRate(result.differenceBps)}: {formatRate(result.landingBps)} from what the swap received against its quote
      {result.feeBps === null ? "" : `, ${formatRate(result.feeBps)} from the fee paid against the fee counted`}. No
      CoinGecko price enters these three figures.
    </>
  );
}

/**
 * For a swap made in this app: expected on the swap card, realized against the same arrival mid, and the difference,
 * as three figures, with what the quote promised and what the swap received under them.
 */
export function ExpectedRealizedLine({ symbol, ...facts }: SwapFacts & { symbol: string }) {
  const result = useComparison(facts);
  if (result === null) return null;
  return (
    <section aria-label="Expected and realized cost" className="flex flex-col gap-2">
      <p className="text-caption font-medium text-app-ink">
        Made in this app: the swap card&apos;s cost against what happened
      </p>
      <dl className="grid gap-3 sm:grid-cols-3">
        <StatTile
          label="Expected"
          value={formatRate(result.expectedBps)}
          hint="All in, on the swap card before signing"
        />
        <StatTile
          label="Realized"
          value={formatRate(result.realizedBps)}
          hint="Against the same arrival mid, fee paid included"
        />
        <StatTile label="Difference" value={formatRate(result.differenceBps)} hint="Realized minus expected" />
      </dl>
      <p className="text-caption tabular-nums text-app-muted">
        {landingText(result, symbol)}
        {result.feeBps === null ? "" : `; the fee paid against the fee counted: ${formatRate(result.feeBps)}`}. No
        CoinGecko price enters these figures: they use the $1 quotes the swap card read.
      </p>
    </section>
  );
}

/** The same, as a row under the swap's inputs in a table of swaps. */
export function ExpectedRealizedRow(facts: SwapFacts) {
  const result = useComparison(facts);
  if (result === null) return null;
  return (
    <tr>
      <td colSpan={COLUMNS} className="px-3 py-2 text-caption tabular-nums text-app-muted">
        <ComparisonText result={result} />
      </td>
    </tr>
  );
}
