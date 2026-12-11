import { isAddress } from "@solana/kit";
import { describeError } from "@/lib/api/describe-error";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { limitReportRequest } from "@/lib/rate-limit/report-limit";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/report-cache";
import { INVALID_WALLET, toReportFailure } from "@/lib/report/ingest/report-error";
import { walletReportSchema } from "@/lib/report/ingest/report-schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ wallet: string }> }): Promise<Response> {
  const { wallet } = await context.params;
  if (!isAddress(wallet)) return Response.json(INVALID_WALLET.body, { status: INVALID_WALLET.status });
  if (!hasCachedReport(wallet)) {
    const refused = limitReportRequest(request);
    if (refused !== null) return refused;
  }
  try {
    return Response.json(walletReportSchema.parse(await retryOnTimeout(() => cachedWalletReport(wallet))));
  } catch (error) {
    console.error("report failed:", describeError(error));
    const failure = toReportFailure(error);
    return Response.json(failure.body, { status: failure.status });
  }
}
