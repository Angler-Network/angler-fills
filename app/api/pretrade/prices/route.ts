import { NOT_FOUND_TEXT } from "@/lib/coingecko/http";
import { pricesQuerySchema } from "@/lib/pretrade/api";
import { readTradePrices } from "@/lib/pretrade/market";
import { pretradeResponse } from "@/lib/pretrade/route";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return pretradeResponse(
    request,
    pricesQuerySchema,
    ({ inputMint, outputMint }) => readTradePrices(inputMint, outputMint),
    NOT_FOUND_TEXT.price,
  );
}
