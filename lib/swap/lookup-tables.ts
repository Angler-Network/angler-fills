import "server-only";
import { type AddressesByLookupTableAddress, address } from "@solana/kit";
import { z } from "zod";
import type { AppConfig } from "@/lib/config/config";
import { rpcCall } from "@/lib/solana/rpc";
import { SwapRefusal } from "./rebuild";

const tablesSchema = z.object({
  value: z.array(
    z
      .object({
        data: z.object({
          parsed: z.object({ type: z.literal("lookupTable"), info: z.object({ addresses: z.array(z.string()) }) }),
        }),
      })
      .nullable(),
  ),
});

/** The addresses stored in each lookup table, which a message needs to name the accounts its indexes point to. */
export async function fetchLookupTables(
  tableAddresses: readonly string[],
  config: Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs">,
): Promise<AddressesByLookupTableAddress> {
  if (tableAddresses.length === 0) return {};
  const { value } = await rpcCall(
    "getMultipleAccounts",
    [tableAddresses, { encoding: "jsonParsed", commitment: "confirmed" }],
    tablesSchema,
    config,
  );
  const tables: AddressesByLookupTableAddress = {};
  tableAddresses.forEach((table, index) => {
    const found = value[index];
    if (!found) throw new SwapRefusal("A lookup table of the route is gone. Ask for a new quote.");
    tables[address(table)] = found.data.parsed.info.addresses.map((entry) => address(entry));
  });
  return tables;
}
