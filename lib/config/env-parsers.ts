import { parseDecimal } from "@/lib/shared/money";
import { z } from "zod";

/** An env value is text: the number parsers coerce it, and a text that is not a whole number fails. */
export const wholeNumber = z.coerce.number().int();
export const positiveInt = wholeNumber.positive();
export const nonNegativeInt = wholeNumber.nonnegative();
export const positiveIntMax = (max: number) => positiveInt.max(max);
export const httpsUrl = z.url({ protocol: /^https$/ });

/** A comma list of whole numbers such as "5,15,60": each at least 1 and at most `max`, sorted, each once. */
export const wholeNumberList = (max: number) =>
  z
    .string()
    .transform((text) => text.split(",").map((part) => part.trim()))
    .pipe(
      z
        .array(z.string().regex(/^\d+$/, "whole numbers only").transform(Number).pipe(z.number().min(1).max(max)))
        .min(1),
    )
    .transform((numbers) => [...new Set(numbers)].sort((a, b) => a - b));

/** A decimal text above zero, such as "1000" or "0.5". The text is kept: money math reads it as an exact decimal. */
export const positiveDecimalText = z.string().regex(/^(?=.*[1-9])\d+(\.\d+)?$/, "a decimal above 0");

/** A blank value means "not set". */
export const optionalText = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== "" ? value.trim() : undefined));

export const booleanFromEnv = z
  .enum(["true", "false", ""])
  .optional()
  .transform((value) => value === "true");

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
