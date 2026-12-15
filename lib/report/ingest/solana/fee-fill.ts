import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import type { WalletReport } from "../../schema/report-schema";

/** Rounds in a row that read nothing new before the server stops: the RPC is down or has blocked the address. */
const IDLE_ROUNDS_LIMIT = 2;

const filling = new Set<string>();

/** The network fees and Token-2022 mints of the report that the Solana RPC limited: what another read may fill in. */
function missingReads(report: WalletReport): number {
  return report.totals.transactionsNetworkFeeRpcLimited + report.totals.mintsMultiplierNotRead;
}

/** True while the server reads the missing fees of the wallet's report in the background. */
export function isFillingFees(wallet: string): boolean {
  return filling.has(wallet);
}

type FeeFill = {
  wallet: string;
  /** Most rounds; 0 reads nothing. */
  rounds: number;
  first: WalletReport;
  /** Builds the report again from the answers already read: only the missing fees are asked of the RPC. */
  rebuild: () => Promise<WalletReport>;
  /** A better report, to keep in place of the one before. */
  publish: (report: WalletReport) => void;
  /** The last report, when the rounds are over. */
  finish: (report: WalletReport) => void;
};

/**
 * Reads the fees the RPC limited again, round after round, until none is missing, the rounds are spent or two rounds in a
 * row read nothing new. It does not wait for the reader: the page asks for the report again and sees the total fill in.
 * One run at a time for a wallet.
 */
export function startFeeFill({ wallet, rounds, first, rebuild, publish, finish }: FeeFill): void {
  if (rounds <= 0 || missingReads(first) === 0 || filling.has(wallet)) return;
  filling.add(wallet);
  void (async () => {
    let current = first;
    let idle = 0;
    try {
      for (let round = 0; round < rounds; round++) {
        const next = await rebuild();
        idle = missingReads(next) < missingReads(current) ? 0 : idle + 1;
        current = next;
        publish(next);
        if (missingReads(next) === 0 || idle >= IDLE_ROUNDS_LIMIT) break;
      }
    } catch (error) {
      console.error("report fee fill failed:", describeError(error));
    } finally {
      filling.delete(wallet);
      finish(current);
    }
  })();
}
