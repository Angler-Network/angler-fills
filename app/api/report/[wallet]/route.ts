import { isAddress } from "@solana/kit";
import { describeError } from "@/lib/api/describe-error";
import { limitReportRequest } from "@/lib/rate-limit/report-limit";
import { isFillingFees } from "@/lib/report/ingest/fee-fill";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/report-cache";
import { INVALID_WALLET, toReportFailure } from "@/lib/report/ingest/report-error";
import { walletReportSchema } from "@/lib/report/ingest/report-schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ wallet: string }> }): Promise<Response> {
  const { wallet } = await context.params;
  if (!isAddress(wallet)) return Response.json(INVALID_WALLET.body, { status: INVALID_WALLET.status });
  const refused = limitReportRequest(request, hasCachedReport(wallet));
  if (refused !== null) return refused;
  try {
    const report = await cachedWalletReport(wallet);
    return Response.json(walletReportSchema.parse({ ...report, feesFilling: isFillingFees(wallet) }));
  } catch (error) {
    console.error("report failed:", describeError(error));
    const failure = toReportFailure(error);
    return Response.json(failure.body, { status: failure.status, headers: failure.headers });
  }
}
