import { z } from "zod";

/** A number Coingecko sent as JSON text, kept as text. Money math parses it with decimal.js, never with Number. OHLCV is the exception: see ohlcv.ts. */
export const decimalString = z.string().regex(/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/, "a decimal number as text");
