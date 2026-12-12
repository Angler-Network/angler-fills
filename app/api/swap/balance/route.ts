import { json } from "@/lib/api/json";
import { queryRoute } from "@/lib/api/query-route";
import { getConfig } from "@/lib/config";
import { HTTP_SERVICE_UNAVAILABLE } from "@/lib/http-status";
import { balanceQuerySchema, type BalanceAnswer } from "@/lib/swap/balance-api";
import { BalanceUnavailableError, readBalance } from "@/lib/solana/balance";

export const dynamic = "force-dynamic";

const DEMO_TEXT = "Demo mode does not read wallet balances.";
const SOURCE = { source: "Solana RPC", endpoint: "getBalance, getTokenAccountsByOwner" } as const;

/** What a wallet holds of one token, read from our RPC. The browser never calls the RPC itself. */
export function GET(request: Request): Promise<Response> {
  const config = getConfig();
  return queryRoute(request, balanceQuerySchema, {
    invalid: "Invalid balance request.",
    read: async ({ owner, mint }): Promise<BalanceAnswer> => {
      if (config.demoMode) throw new BalanceUnavailableError(DEMO_TEXT);
      const amount = await readBalance(owner, mint, config);
      return { amount, provenance: { ...SOURCE, readAt: new Date().toISOString(), mode: "live", cacheSeconds: null } };
    },
    onError: (error) =>
      json(
        { error: error instanceof BalanceUnavailableError ? error.message : "The balance could not be read." },
        HTTP_SERVICE_UNAVAILABLE,
      ),
  });
}
