import { formatTokenAmount } from "@/lib/shared/format";

/** An invalid-amount row can hold text that is not a decimal at all: show it as it is. */
export function formatAmount(amount: string): string {
  try {
    return formatTokenAmount(amount);
  } catch {
    return amount;
  }
}
