import { formatBps, formatPercent } from "@/lib/money";
import type { PreTrade } from "@/hooks/use-pre-trade";
import type { GaugeReady } from "@/lib/gauge/api";
import { formatAge } from "@/lib/gauge/format";
import { formatUtcIso } from "@/lib/report/view/format-time";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { SourceNote } from "./source-note";

type GaugeSectionProps = {
  gauge: PreTrade["gauge"];
  buyToken: SwapToken;
};

const UNAVAILABLE_TEXT = {
  no_angler_key: "Angler news is not configured on this server.",
  no_news_recording: "Angler news is not recorded in this demo.",
  news_failed: "Angler news could not be read.",
} as const;

function Title() {
  return <h3 className="text-label font-semibold text-app-ink">Am I late?</h3>;
}

function Message({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Title />
      <p className="text-label text-app-muted">{children}</p>
    </div>
  );
}

function ReadyGauge({ data }: { data: GaugeReady }) {
  const { sample, settings, newest } = data;
  const tokens = `${sample.tokens.length} ${sample.tokens.length === 1 ? "token" : "tokens"}`;
  const age = data.recorded
    ? `${formatAge(data.ageSeconds)}, as of ${formatUtcIso(data.asOf)} (recorded)`
    : `${formatAge(data.ageSeconds)} ago`;
  return (
    <div className="flex flex-col gap-1.5">
      <Title />
      <Row label={`Newest news on ${data.symbol}, ingested by Angler`}>{age}</Row>
      {data.medianShare === null ? (
        <p className="text-label text-app-muted">
          Not enough data: {sample.size} past {sample.size === 1 ? "item" : "items"} priced at this age, at least{" "}
          {settings.minSample} needed.
        </p>
      ) : (
        <>
          <Row label="Median share of the move already done at this age">{formatPercent(data.medianShare)}</Row>
          <Row label="Past items it comes from">{`${sample.size} items on ${tokens}`}</Row>
        </>
      )}
      <SourceNote asOf={data.asOf} recorded={data.recorded}>
        Angler news and Coingecko minute candles. Newest item: importance {newest.importanceScore}, published{" "}
        {formatUtcIso(newest.publishedAt)}. Past items: importance within {settings.importanceBand} points, on tokens
        whose pool liquidity is within {settings.liquidityBand}x of this one&apos;s
        {sample.tokens.length === 0 ? "" : ` (${sample.tokens.map((entry) => entry.symbol).join(", ")})`}, that moved at
        least {formatBps(settings.minMoveBps, 0)} in the {settings.horizonMinutes} minutes after publication. The share
        is the price at this age after the ingest, over the whole move of those {settings.horizonMinutes} minutes.
        {data.recorded
          ? " The other tokens come from the trending and top pools at the time of the recording, not of the news."
          : ""}
      </SourceNote>
    </div>
  );
}

/** How much of a news move has usually happened by the age of the newest news on the token being bought. */
export function GaugeSection({ gauge, buyToken }: GaugeSectionProps) {
  if (gauge.status === "idle") return null;
  if (gauge.status === "loading")
    return <p className="text-label text-app-muted">Reading the news on {buyToken.symbol}…</p>;
  if (gauge.status === "error") {
    return <Message>The gauge is unavailable: market data could not be read.</Message>;
  }
  const { data } = gauge;
  switch (data.status) {
    case "ready":
      return <ReadyGauge data={data} />;
    case "past_horizon":
      return (
        <Message>
          {`The newest news on ${data.symbol} is ${formatAge(data.ageSeconds)} old, past the ${data.horizonMinutes} minutes the gauge measures: the move it started is over.`}
        </Message>
      );
    case "no_pool":
      return <Message>{`No gauge: Coingecko lists no pool with a known liquidity for ${buyToken.symbol}.`}</Message>;
    case "news_unavailable":
      return <Message>{UNAVAILABLE_TEXT[data.reason]}</Message>;
    case "no_news":
      return (
        <Message>
          {data.reason === "no_listed_coin"
            ? `No news matched: Coingecko links ${data.symbol} to no listed coin.`
            : `No news on ${data.symbol} since ${data.windowFrom.slice(0, 10)}.`}
        </Message>
      );
  }
}
