import { HeadlineTitle } from "@/components/report/latency/headline-title";
import type { LatencyArticle } from "@/lib/report/schema/latency-schema";
import { formatUtcIso } from "@/lib/shared/format-time";
import { formatDelay } from "@/lib/shared/format-time";

type LatencyNewsCellProps = {
  news: LatencyArticle;
};

/** The article with both of its times: the app could act from the ingest time, not from the publication time. */
export function LatencyNewsCell({ news }: LatencyNewsCellProps) {
  return (
    <td className="px-3 py-2">
      <div>
        <HeadlineTitle {...news} />
      </div>
      <div className="text-caption text-app-muted tabular-nums">Published {formatUtcIso(news.publishedAt)}</div>
      <div className="text-caption text-app-muted tabular-nums">
        Read by Angler {formatUtcIso(news.ingestedAt)}
        <span title={`${news.ingestLagSeconds} seconds from publication to the time Angler read it`}>
          {" "}
          (Angler lag {formatDelay(news.ingestLagSeconds)})
        </span>
      </div>
      <div className="text-caption text-app-faint">Importance {news.importanceScore}</div>
    </td>
  );
}
