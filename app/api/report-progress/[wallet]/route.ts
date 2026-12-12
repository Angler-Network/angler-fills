import { isAddress } from "@solana/kit";
import { INVALID_WALLET } from "@/lib/report/ingest/report-error";
import { readProgress } from "@/lib/report/ingest/report-progress";
import { reportProgressSchema } from "@/lib/report/progress";

export const dynamic = "force-dynamic";

/** Where a build of the wallet's report stands. It reads memory and calls no upstream, so it is not rate limited. */
export async function GET(_request: Request, context: { params: Promise<{ wallet: string }> }): Promise<Response> {
  const { wallet } = await context.params;
  if (!isAddress(wallet)) return Response.json(INVALID_WALLET.body, { status: INVALID_WALLET.status });
  return Response.json(reportProgressSchema.parse(readProgress(wallet)), { headers: { "Cache-Control": "no-store" } });
}
