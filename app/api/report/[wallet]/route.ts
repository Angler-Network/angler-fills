import { isAddress } from "@solana/kit";
import { failureResponse } from "@/lib/api/errors/api-error";
import { describeError } from "@/lib/api/errors/describe-error";
import { roundDecimals } from "@/lib/api/round-decimals";
import { limitReportRequest } from "@/lib/rate-limit/report-limit";
import { isFillingFees } from "@/lib/report/ingest/solana/fee-fill";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/cache/report-cache";
import { invalidWallet, toReportFailure } from "@/lib/report/ingest/report-error";
import { walletReportSchema } from "@/lib/report/schema/report-schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ wallet: string }> }): Promise<Response> {
  const { wallet } = await context.params;
  if (!isAddress(wallet)) return failureResponse(invalidWallet());
  const refused = limitReportRequest(request, hasCachedReport(wallet));
  if (refused !== null) return refused;
  try {
    const report = await cachedWalletReport(wallet);
    return Response.json(roundDecimals(walletReportSchema.parse({ ...report, feesFilling: isFillingFees(wallet) })));
  } catch (error) {
    console.error("report failed:", describeError(error));
    return failureResponse(toReportFailure(error));
  }
}
