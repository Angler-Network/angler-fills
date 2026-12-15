import { CoingeckoAttribution } from "@/components/ui/attribution";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { PROVIDER_LABELS, SOURCE_LABELS } from "@/lib/report/view/swaps/labels";
import { Card } from "@/components/ui/card";

type ReportSourcesProps = {
  sources: WalletReport["sources"];
};

const SOURCE_KEYS = Object.keys(SOURCE_LABELS) as (keyof WalletReport["sources"])[];

/** Where each kind of price comes from, so a row can be redone from the same data. */
export function ReportSources({ sources }: ReportSourcesProps) {
  return (
    <Card titleId="sources-title" title="Where the numbers come from">
      <dl className="flex flex-col gap-3 text-control">
        {SOURCE_KEYS.map((key) => (
          <div key={key}>
            <dt className="text-app-ink">
              {SOURCE_LABELS[key]} <span className="text-app-muted">({PROVIDER_LABELS[sources[key].provider]})</span>
            </dt>
            <dd className="break-all font-mono text-caption text-app-faint">{sources[key].endpoint}</dd>
            <dd className="text-caption text-app-muted">{sources[key].note}</dd>
          </div>
        ))}
      </dl>
      <CoingeckoAttribution subject="Prices and pool data" />
    </Card>
  );
}
