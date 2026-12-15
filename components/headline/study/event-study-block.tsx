import type { Study } from "@/lib/headline/study/schema";
import type { Rule } from "@/lib/headline/types";
import { bucketLabel, studySentence } from "@/lib/headline/view/study/study-view";
import { formatCount, formatRate, MINUS } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import { Card } from "@/components/ui/card";
import { AveragePathChart } from "./average-path-chart";
import { signedRate } from "@/lib/headline/view/study/study-view";

type EventStudyBlockProps = {
  study: Study;
  symbol: string;
  rule: Rule;
};

/** A quartile in whole bps with its true minus: "−12". */
const plainBps = (value: string) => parseDecimal(value).toFixed(0).replace(/^-/, MINUS);

type Row = { label: string; priced: number; byHorizon: Study["all"]["byHorizon"] };

function Cell({ point, cost }: { point: Study["all"]["byHorizon"][number]; cost: string }) {
  if (point.median === null || point.q1 === null || point.q3 === null) {
    return <td className="px-3 py-2 text-app-faint">n = {point.n}</td>;
  }
  const inside = parseDecimal(point.median).abs().lte(parseDecimal(cost));
  return (
    <td className="px-3 py-2 tabular-nums">
      <span className={inside ? "text-app-muted" : "text-app-ink"}>{signedRate(point.median)}</span>
      <span className="block text-caption text-app-faint">
        {plainBps(point.q1)} to {plainBps(point.q3)} bps · n = {point.n}
      </span>
    </td>
  );
}

/** How far the price moved after the rule's headlines, set against the cost of the round trip. A figure grey inside the cost is not larger than it. */
export function EventStudyBlock({ study, symbol, rule }: EventStudyBlockProps) {
  if (study.all.priced === 0) return null;
  const sentence = studySentence(study, symbol, rule);
  const rows: Row[] = [
    { label: `All, importance ${rule.minImportance} or more`, ...study.all },
    ...(study.buckets.length > 1 ? study.buckets.map((bucket) => ({ label: bucketLabel(bucket), ...bucket })) : []),
  ];
  return (
    <Card titleId="study-title" title="How far the price moved after a headline">
      {sentence !== null && <p className="text-control text-app-ink">{sentence}</p>}
      <AveragePathChart study={study} priced={study.all.priced} />
      <div role="region" aria-label="Move by importance, scrolls sideways" tabIndex={0} className="overflow-x-auto">
        <table className="w-full text-left text-control">
          <caption className="pb-2 text-left text-caption text-app-muted">
            Median move from the entry price, with the first to the third quartile. Grey: inside the round-trip cost of{" "}
            {formatRate(study.roundTripBps)}.
          </caption>
          <thead>
            <tr className="text-[11px] font-medium text-app-faint">
              <th scope="col" className="px-3 py-2 font-normal">
                Importance
              </th>
              {study.all.byHorizon.map(({ minutes }) => (
                <th key={minutes} scope="col" className="px-3 py-2 font-normal">
                  After {minutes} min
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-app-hairline">
                <th scope="row" className="px-3 py-2 font-normal text-app-ink">
                  {row.label}
                  <span className="block text-caption text-app-faint">
                    {formatCount(row.priced, "headline")} with a price
                  </span>
                </th>
                {row.byHorizon.map((point) => (
                  <Cell key={point.minutes} point={point} cost={study.roundTripBps} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
