import "server-only";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { NO_RECORDED_WALLET, readManifest } from "@/lib/coingecko/manifest";
import { type WalletWindow, walletWindow } from "@/lib/coingecko/report-requests";
import type { AppConfig } from "@/lib/config";

export type ReportWindow = {
  window: WalletWindow;
  /** When the prices and the pool liquidity were read. In demo mode: when the fixtures were recorded. */
  dataAsOf: string;
};

/** Demo mode reads the window the fixtures were recorded for, because the window is part of the request that names a fixture. */
export async function reportWindow(config: AppConfig, now: Date): Promise<ReportWindow> {
  if (!config.demoMode) return { window: walletWindow(now), dataAsOf: now.toISOString() };
  const manifest = await readManifest().catch(() => {
    throw new CoingeckoError("fixture", "fixtures/manifest.json", "no recorded manifest. Run pnpm fixtures:record.");
  });
  if (manifest.wallet === null) throw new CoingeckoError("fixture", "fixtures/manifest.json", NO_RECORDED_WALLET);
  return { window: manifest.wallet.window, dataAsOf: manifest.recordedAt };
}
