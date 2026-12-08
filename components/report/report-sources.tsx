import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { PROVIDER_LABELS, SOURCE_LABELS } from "@/lib/report/view/labels";

type ReportSourcesProps = {
  sources: WalletReport["sources"];
};

const SOURCE_KEYS = Object.keys(SOURCE_LABELS) as (keyof WalletReport["sources"])[];

/** Where each kind of price comes from, so a row can be redone from the same data. */
export function ReportSources({ sources }: ReportSourcesProps) {
  return (
    <section aria-labelledby="sources-title" className="flex flex-col gap-3 rounded-card bg-app-card p-4">
      <h2 id="sources-title" className="text-title">
        Where the numbers come from
      </h2>
      <dl className="flex flex-col gap-3 text-body">
        {SOURCE_KEYS.map((key) => (
          <div key={key}>
            <dt className="text-app-ink">
              {SOURCE_LABELS[key]} <span className="text-app-muted">({PROVIDER_LABELS[sources[key].provider]})</span>
            </dt>
            <dd className="break-all font-mono text-label text-app-faint">{sources[key].endpoint}</dd>
            <dd className="text-label text-app-muted">{sources[key].note}</dd>
          </div>
        ))}
      </dl>
      <CoingeckoAttribution subject="Prices and pool data" />
    </section>
  );
}
