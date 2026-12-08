import { z } from "zod";

/** A number as text, exactly as Coingecko sent it. Money math parses it with decimal.js, never with Number. */
export const decimalString = z.string().regex(/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/, "a decimal number as text");
