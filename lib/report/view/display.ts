import { formatDecimal } from "../../money";

/** An invalid-amount row can hold text that is not a decimal at all: show it as it is. */
export function formatAmount(amount: string): string {
  try {
    return formatDecimal(amount);
  } catch {
    return amount;
  }
}
