import "server-only";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { NO_RECORDED_WALLET, readRecordedManifest } from "@/lib/coingecko/recording/manifest";
import { type WalletWindow, walletWindow } from "@/lib/coingecko/endpoints/report-requests";
import type { AppConfig } from "@/lib/config/config";

/** Demo mode reads the window the fixtures were recorded for, because the window is part of the request that names a fixture. */
export async function reportWindow(config: AppConfig, now: Date): Promise<WalletWindow> {
  if (!config.demoMode) return walletWindow(now);
  const manifest = await readRecordedManifest();
  if (manifest.wallet === null) throw new CoingeckoError("fixture", "fixtures/manifest.json", NO_RECORDED_WALLET);
  return manifest.wallet.window;
}
