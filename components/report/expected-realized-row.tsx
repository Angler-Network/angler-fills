"use client";

import { useSyncExternalStore } from "react";
import { formatRate } from "@/lib/format";
import { compareRealized, readExpected } from "@/lib/swap/expected-record";

const COLUMNS = 8;
const noSubscription = () => () => undefined;

type SwapFacts = {
  signature: string;
  sold: { address: string; amount: string };
  bought: { address: string; amount: string };
  /** The fee the transaction paid, in lamports. */
  feeLamports: number;
};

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

/** For a swap made in this app: expected on the swap card, realized against the same arrival mid, and the difference. */
export function ExpectedRealizedLine(facts: SwapFacts) {
  const result = useComparison(facts);
  if (result === null) return null;
  return (
    <p className="text-caption tabular-nums text-app-muted">
      <ComparisonText result={result} />
    </p>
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
