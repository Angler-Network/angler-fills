import { z } from "zod";
import { parseDecimal } from "@/lib/shared/money";

/** A decimal string above `floor`, kept as text so the gauge compares it with decimal.js. */
export function decimalAbove(floor: number, label: string) {
  return z.string().refine((value): boolean => {
    try {
      return parseDecimal(value).gt(floor);
    } catch {
      return false;
    }
  }, label);
}
