import { isAddress } from "@solana/kit";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { cachedWalletReport } from "@/lib/report/ingest/report-cache";
import { INVALID_WALLET, toReportFailure } from "@/lib/report/ingest/report-error";
import { walletReportSchema } from "@/lib/report/ingest/report-schema";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ wallet: string }> }): Promise<Response> {
  const { wallet } = await context.params;
  if (!isAddress(wallet)) return Response.json(INVALID_WALLET.body, { status: INVALID_WALLET.status });
  try {
    return Response.json(walletReportSchema.parse(await cachedWalletReport(wallet)));
  } catch (error) {
    // CoingeckoError texts never carry the key. Other errors are logged by type only.
    console.error("report failed:", error instanceof CoingeckoError ? error.message : (error as Error).name);
    const failure = toReportFailure(error);
    return Response.json(failure.body, { status: failure.status });
  }
}
