import { formatCount } from "@/lib/shared/format";
import { CALL_BUDGET_REACHED } from "@/lib/coingecko/errors";
import type { WalletReport } from "../../schema/report-schema";

export type PartialSummary = {
  /** "Partial: 12 of 189 fees read, 10 swaps not priced". */
  label: string;
  /** One explanation for each part that is missing, for the chip to open. */
  reasons: string[];
};

type PartialInput = Pick<WalletReport, "rows" | "totals" | "counts" | "feesFilling">;

function feeReason(totals: WalletReport["totals"], filling: boolean): string {
  const { swapsNetworkFeeRpcLimited: swaps, transactionsNetworkFeeRpcLimited: transactions } = totals;
  const next = filling
    ? "The server reads the rest in the background and this page fills in the total: you do not need to reload."
    : "The server has stopped trying for now. Load the report again later to read the rest; the fees already read are kept.";
  return `The network fees of ${formatCount(swaps, "swap")} (${formatCount(transactions, "transaction")}) are not in the total cost. A fee comes from the Solana RPC, and the public RPC refuses reads when many arrive. ${next}`;
}

function multiplierReason(totals: WalletReport["totals"], filling: boolean): string {
  const mints = formatCount(totals.mintsMultiplierNotRead, "token");
  const next = filling
    ? "The server reads them again in the background."
    : "Load the report again later to read the rest.";
  return `${formatCount(totals.swapsMultiplierNotRead, "swap")} left out of the totals: the multiplier of ${mints} could not be read because the Solana RPC did not serve the mint. Without it the unit of the amounts is not known and the cost could be off by the multiplier. ${next}`;
}

/**
 * What a report that is not whole says, in one chip: the fees and mints the RPC limited (with the swaps they leave
 * unpriced), the swaps past the call budget, and the trades past what one report reads. Null for a whole report.
 */
export function partialSummary(report: PartialInput): PartialSummary | null {
  const { totals, counts, feesFilling } = report;
  const transactions = new Set(report.rows.map((row) => row.swap.txSignature)).size;
  const limited = totals.transactionsNetworkFeeRpcLimited;
  const notPriced = totals.swapsBudgetExhausted + totals.swapsMultiplierNotRead;
  const parts = [
    limited > 0 ? `${transactions - limited} of ${transactions} fees read` : null,
    notPriced > 0 ? `${formatCount(notPriced, "swap")} not priced` : null,
    counts.truncated ? `first ${counts.tradesRead} trades` : null,
  ].filter((part) => part !== null);
  if (parts.length === 0) return null;
  const reasons = [
    limited > 0 ? feeReason(totals, feesFilling) : null,
    totals.swapsMultiplierNotRead > 0 ? multiplierReason(totals, feesFilling) : null,
    totals.swapsBudgetExhausted > 0
      ? `${formatCount(totals.swapsBudgetExhausted, "swap")} left out of the totals: ${CALL_BUDGET_REACHED}. The wallet trades in more pools than one report may read; the swaps read first are priced, the others are listed as not read.`
      : null,
    counts.truncated
      ? `This wallet has more trades in the window than one report reads. The figures cover the ${counts.tradesRead} trades read.`
      : null,
  ].filter((reason) => reason !== null);
  return { label: `Partial: ${parts.join(", ")}`, reasons };
}
