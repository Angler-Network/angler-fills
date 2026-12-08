import { z } from "zod";

/** An env value is text: the number parsers coerce it, and a text that is not a whole number fails. */
export const wholeNumber = z.coerce.number().int();
export const positiveInt = wholeNumber.positive();
export const nonNegativeInt = wholeNumber.nonnegative();
export const positiveIntMax = (max: number) => positiveInt.max(max);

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
