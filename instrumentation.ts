// Runs once when a server starts. The warm-up waits `HEADLINE_WARM_DELAY_SECONDS`, then reads the providers in the
// background, a few reads at a time: the server answers every request at once from the first second.
export async function register(): Promise<void> {
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  const { getConfig } = await import("@/lib/config/config");
  const { MS_PER_SECOND } = await import("@/lib/shared/time");
  const { keepLandingWarm } = await import("@/lib/landing/keep-warm");
  const { warmHeadlineCaches } = await import("@/lib/headline/ingest/warm/warm");
  const { keepRulesWarm } = await import("@/lib/headline/ingest/warm/keep-rules-warm");
  const config = getConfig();
  const start = () => {
    // The landing page and the default rule first: they are what a visitor opens first.
    keepLandingWarm(config);
    warmHeadlineCaches(config).catch((error: unknown) => {
      console.error("warm-up failed:", error instanceof Error ? error.message : "unknown");
    });
    keepRulesWarm(config).catch((error: unknown) => {
      console.error("keeping the rules warm failed:", error instanceof Error ? error.message : "unknown");
    });
  };
  setTimeout(start, config.headline.warmDelaySeconds * MS_PER_SECOND).unref();
}
