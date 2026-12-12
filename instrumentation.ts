// Runs once when a server starts. The warm-up reads the providers in the background: the server answers at once.
export async function register(): Promise<void> {
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  const { warmHeadlineCaches } = await import("@/lib/headline/ingest/warm");
  warmHeadlineCaches().catch((error: unknown) => {
    console.error("warm-up failed:", error instanceof Error ? error.message : "unknown");
  });
}
