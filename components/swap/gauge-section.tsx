import { formatDuration, formatPercent, formatRate, formatRelativeTime } from "@/lib/format";
import type { PreTrade } from "@/hooks/use-pre-trade";
import type { GaugeReady } from "@/lib/gauge/api";
import { formatUtcIso } from "@/lib/report/view/format-time";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { Section } from "./section";
import { SourceNote } from "./source-note";
import { Notice } from "@/components/ui/notice";

type GaugeSectionProps = {
  gauge: PreTrade["gauge"];
  buyToken: SwapToken;
};

const UNAVAILABLE_TEXT = {
  no_angler_key: "Angler news is not configured on this server.",
  no_news_recording: "Angler news is not recorded in this demo.",
  news_failed: "Angler news could not be read.",
} as const;

const TITLE = "Am I late?";

function Message({ children }: { children: string }) {
  return (
    <Section title={TITLE}>
      <Notice size="caption" announce={false}>
        {children}
      </Notice>
    </Section>
  );
}

function ReadyGauge({ data }: { data: GaugeReady }) {
  const { sample, settings, newest } = data;
  const tokens = `${sample.tokens.length} ${sample.tokens.length === 1 ? "token" : "tokens"}`;
  const age = data.recorded
    ? `${formatDuration(data.ageSeconds)}, as of ${formatUtcIso(data.asOf)} (recorded)`
    : formatRelativeTime(data.ageSeconds);
  return (
    <Section title={TITLE}>
      <Row label={`Newest news on ${data.symbol}, read by Angler`}>{age}</Row>
      {data.medianShare === null ? (
        <Notice size="caption" announce={false}>
          Not enough data: {sample.size} past {sample.size === 1 ? "item" : "items"} with a price at this age, at least{" "}
          {settings.minSample} needed.
        </Notice>
      ) : (
        <>
          <Row label="Median share of the move already done at this age">{formatPercent(data.medianShare)}</Row>
          <Row label="Past items it comes from">{`${sample.size} items on ${tokens}`}</Row>
        </>
      )}
      <SourceNote read={{ readAt: data.asOf, mode: data.recorded ? "demo" : "live" }}>
        Angler news and Coingecko minute candles. Newest item: importance {newest.importanceScore}, published{" "}
        {formatUtcIso(newest.publishedAt)}. Past items: importance within {settings.importanceBand} points, on tokens
        whose pool liquidity is within {settings.liquidityBand}x of this one&apos;s
        {sample.tokens.length === 0 ? "" : ` (${sample.tokens.map((entry) => entry.symbol).join(", ")})`}, that moved at
        least {formatRate(settings.minMoveBps)} in the {settings.horizonMinutes} minutes after publication. The share is
        the price at this age after Angler read the news, over the whole move of those {settings.horizonMinutes}{" "}
        minutes.
        {data.recorded
          ? " The other tokens come from the trending and top pools at the time of the recording, not of the news."
          : ""}
      </SourceNote>
    </Section>
  );
}

/**
 * What the gauge adds to the cost strip, in one grey line: how old the newest news is and how much of its move is
 * usually done by then, or that there is no fresh news. The full block is under Details; the states that belong only
 * there (loading, an error, a missing key) have no line.
 */
export function GaugeSummary({ gauge, buyToken }: GaugeSectionProps) {
  if (gauge.status !== "ready") return null;
  const { data } = gauge;
  switch (data.status) {
    case "ready":
      return (
        <p className="text-caption tabular-nums text-app-muted">
          {`Newest news on ${data.symbol} is ${formatDuration(data.ageSeconds)} old${
            data.medianShare === null
              ? ""
              : `: a median ${formatPercent(data.medianShare)} of such a move is done by then`
          }.`}
        </p>
      );
    case "past_horizon":
      return (
        <p className="text-caption text-app-muted">
          {`No fresh news on ${data.symbol}, the newest is ${formatDuration(data.ageSeconds)} old.`}
        </p>
      );
    case "no_news":
      return data.reason === "no_listed_coin" ? null : (
        <p className="text-caption text-app-muted">{`No news on ${buyToken.symbol} since ${data.windowFrom.slice(0, 10)}.`}</p>
      );
    default:
      return null;
  }
}

/** How much of a news move has usually happened by the age of the newest news on the token being bought. */
export function GaugeSection({ gauge, buyToken }: GaugeSectionProps) {
  if (gauge.status === "idle") return null;
  if (gauge.status === "loading")
    return (
      <Notice size="caption" announce={false}>
        Reading the news on {buyToken.symbol}…
      </Notice>
    );
  if (gauge.status === "error") {
    return <Message>{gauge.message}</Message>;
  }
  const { data } = gauge;
  switch (data.status) {
    case "ready":
      return <ReadyGauge data={data} />;
    case "past_horizon":
      return (
        <Message>
          {`The newest news on ${data.symbol} is ${formatDuration(data.ageSeconds)} old, past the ${data.horizonMinutes} minutes the gauge measures: the move it started is over.`}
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
