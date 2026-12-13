import { beforeEach, describe, expect, it, vi } from "vitest";
import { txReportSchema } from "@/lib/report/tx/tx-report-schema";
import { EXAMPLE, useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const SAMPLE = EXAMPLE["REPORT_TX_DEMO_SAMPLE_SIGNATURE"] ?? "";

async function txReport(signature: string) {
  const { GET } = await loadRoute("report/tx/[signature]");
  return answerOf(await GET(getRequest(`/api/report/tx/${signature}`), { params: Promise.resolve({ signature }) }));
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET /api/report/tx/[signature]", () => {
  it.each(["nope", "1".repeat(60), "0".repeat(88), "../../etc"])(
    "refuses the signature %j before it calls anything",
    async (signature) => {
      useDemoEnv();
      const { calls } = installUpstreams({});
      const answer = await txReport(signature);
      expect(answer).toMatchObject({ status: 400, body: { error: "invalid_signature" } });
      expect(calls).toEqual([]);
    },
  );

  it("prices the sample swap from the recordings, with the wallet report's figures", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const answer = await txReport(SAMPLE);
    expect(answer.status).toBe(200);
    expect(calls).toEqual([]);
    const report = txReportSchema.parse(answer.body);
    expect(report).toMatchObject({ mode: "demo", signature: SAMPLE, signatureCount: 2 });
    const { outcome } = report;
    if (outcome.kind !== "swap") throw new Error(`expected a swap, got ${outcome.kind}`);
    // The second signer swapped; a relayer paid the fee. The amounts are the signer's balance changes, not Coingecko's.
    expect(outcome).toMatchObject({
      signer: "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS",
      signerPaidFee: false,
      sold: { address: "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM", amount: "14614.185502" },
      bought: { address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", amount: "149.084107" },
      otherSol: null,
    });
    expect(outcome.pricing.status).toBe("priced");
  });

  it("says a signature with no recording has none, in demo mode", async () => {
    useDemoEnv();
    installUpstreams({});
    const answer = await txReport(SAMPLE.replace(/.$/, SAMPLE.endsWith("A") ? "B" : "A"));
    expect(answer).toMatchObject({ status: 404, body: { error: "no_demo_data" } });
  });
});
