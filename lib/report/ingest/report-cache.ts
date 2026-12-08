import "server-only";
import { type AppConfig, getConfig } from "@/lib/config";
import { buildWalletReport } from "./build-report";
import type { WalletReport } from "./report-schema";
import { MS_PER_SECOND } from "@/lib/time";

type Entry = { expiresAt: number; report: Promise<WalletReport> };

/**
 * Finished reports by wallet, in memory, so a reload or a second tab does not repeat the fan-out to Coingecko.
 * The pending report is stored too: two requests for the same wallet at once share one build. A failed build is
 * not kept. When full, the oldest wallet goes first.
 */
export class ReportCache {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxWallets: number,
    private readonly now: () => number = Date.now,
  ) {}

  get(wallet: string, build: () => Promise<WalletReport>): Promise<WalletReport> {
    const found = this.entries.get(wallet);
    if (found !== undefined && found.expiresAt > this.now()) return found.report;
    this.entries.delete(wallet);
    if (this.ttlMs <= 0) return build();

    const report = build();
    report.catch(() => {
      if (this.entries.get(wallet)?.report === report) this.entries.delete(wallet);
    });
    if (this.entries.size >= this.maxWallets) this.entries.delete(this.entries.keys().next().value as string);
    this.entries.set(wallet, { expiresAt: this.now() + this.ttlMs, report });
    return report;
  }
}

let shared: ReportCache | undefined;

export function cachedWalletReport(wallet: string, config: AppConfig = getConfig()): Promise<WalletReport> {
  shared ??= new ReportCache(config.coingecko.cacheSeconds * MS_PER_SECOND, config.report.cacheMaxWallets);
  return shared.get(wallet, () => buildWalletReport(wallet, config));
}
