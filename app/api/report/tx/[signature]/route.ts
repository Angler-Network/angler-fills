import { failureResponse } from "@/lib/api/errors/api-error";
import { describeError } from "@/lib/api/errors/describe-error";
import { roundDecimals } from "@/lib/api/round-decimals";
import { getConfig } from "@/lib/config/config";
import { limitReportRequest } from "@/lib/rate-limit/report-limit";
import { cachedTxReport, hasCachedTxReport } from "@/lib/report/tx/tx-cache";
import { invalidSignature, toTxFailure } from "@/lib/report/tx/tx-error";
import { txReportSchema } from "@/lib/report/tx/tx-report-schema";
import { isSolanaSignature } from "@/lib/solana/transaction/signature";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ signature: string }> }): Promise<Response> {
  const { signature } = await context.params;
  if (!isSolanaSignature(signature)) return failureResponse(invalidSignature());
  const refused = limitReportRequest(request, hasCachedTxReport(signature));
  if (refused !== null) return refused;
  try {
    return Response.json(roundDecimals(txReportSchema.parse(await cachedTxReport(signature))));
  } catch (error) {
    console.error("transaction report failed:", describeError(error));
    return failureResponse(toTxFailure(error, getConfig().demoMode));
  }
}
