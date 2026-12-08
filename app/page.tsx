import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";

export default function SpotPage() {
  return (
    <section className="rounded-card bg-app-card p-4">
      <h1 className="text-title">Spot</h1>
      <p className="text-body text-app-muted">The spot screen lands here.</p>
      <CoingeckoAttribution subject="Market data" />
    </section>
  );
}
