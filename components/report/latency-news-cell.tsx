import type { LatencyArticle } from "@/lib/report/ingest/latency-schema";
import { formatUtcIso } from "@/lib/report/view/format-time";
import { formatDelay } from "@/lib/report/view/latency-view";

type LatencyNewsCellProps = {
  news: LatencyArticle;
};

/** The article with both of its times: the app could act from the ingest time, not from the publication time. */
export function LatencyNewsCell({ news }: LatencyNewsCellProps) {
  return (
    <td className="px-3 py-2">
      {news.url === null ? (
        <div className="text-app-ink">{news.title}</div>
      ) : (
        <a
          href={news.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${news.title} (opens the article in a new tab)`}
          className="text-app-ink underline-offset-2 hover:underline"
        >
          {news.title}
        </a>
      )}
      <div className="text-label text-app-muted tabular-nums">Published {formatUtcIso(news.publishedAt)}</div>
      <div className="text-label text-app-muted tabular-nums">
        Ingested {formatUtcIso(news.ingestedAt)}
        <span title={`${news.ingestLagSeconds} seconds from publication to ingest`}>
          {" "}
          (Angler lag {formatDelay(news.ingestLagSeconds)})
        </span>
      </div>
      <div className="text-label text-app-faint">Importance {news.importanceScore}</div>
    </td>
  );
}
