"use client";

import { useSyncExternalStore } from "react";
import { formatRate } from "@/lib/format";
import type { ReportRow } from "@/lib/report/ingest/report-schema";
import { compareRealized, readExpected } from "@/lib/swap/expected-record";

const COLUMNS = 8;
const noSubscription = () => () => undefined;

/**
 * For a swap made in this app, in this browser: the all-in cost the swap card expected, the cost the swap realized
 * against the same arrival mid, and the difference. Nothing for any other swap: it has no arrival mid, only the
 * reference candle the row prices it with.
 */
export function ExpectedRealizedRow({ row }: { row: ReportRow }) {
  const signature = row.swap.txSignature;
  const stored = useSyncExternalStore(
    noSubscription,
    () => JSON.stringify(readExpected(signature)),
    () => "null",
  );
  const record = JSON.parse(stored) as ReturnType<typeof readExpected>;
  if (record === null || record.inputMint !== row.swap.sold.address || record.outputMint !== row.swap.bought.address) {
    return null;
  }
  const fee = "networkFee" in row && row.networkFee.status === "priced" ? row.networkFee : null;
  const result = compareRealized(record, {
    soldAmount: row.swap.sold.amount,
    boughtAmount: row.swap.bought.amount,
    feeUsd: fee?.usd ?? null,
    feeLamports: Number(row.swap.networkFeeLamports ?? 0),
  });
  return (
    <tr>
      <td colSpan={COLUMNS} className="px-3 py-2 text-caption tabular-nums text-app-muted">
        <span className="font-medium text-app-ink">Made in this app.</span> Expected {formatRate(result.expectedBps)}{" "}
        all in on the swap card; realized {formatRate(result.realizedBps)} against the same arrival mid; difference{" "}
        {formatRate(result.differenceBps)}: {formatRate(result.landingBps)} from what the swap received against its
        quote
        {result.feeBps === null ? "" : `, ${formatRate(result.feeBps)} from the fee paid against the fee counted`}. The
        cost in the row uses another reference, the pool&apos;s minute candle on CoinGecko, which can sit off the price
        the swap met.
      </td>
    </tr>
  );
}
