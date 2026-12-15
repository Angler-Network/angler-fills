"use client";

import type { Bar, ChartWidget } from "@angler-network/charts";
import { keepTrueMinus } from "./true-minus";
import { useEffect, useRef, useState } from "react";
import { type ChartCandle, pricePrecision } from "@/lib/spot/chart/chart-data";
import { type ChartFacts, chartSummary, summaryFacts } from "@/lib/spot/chart/chart-summary";
import { anglerTheme } from "./angler-theme";
import { CloseLineChart } from "./close-line-chart";

type PoolChartProps = {
  candles: readonly ChartCandle[];
  /** The timeframe's label ("1h"), which the widget's legend shows next to the prices. */
  intervalLabel: string;
  /** True until the candles are there: the widget's summary would say "no data" for an empty chart that is only waiting. */
  loading: boolean;
};

/** `data-chart` on the chart's container: "loading" until the widget draws, then "ready", or "error" when the browser cannot. */
type ChartState = "loading" | "ready" | "error";

const MS_PER_SECOND = 1000;
/** The library refreshes its own summary at most once a second; this one follows a pan or a zoom about as fast. */
const SUMMARY_REFRESH_MS = 2000;

/**
 * The Sora file the chart engine loads in its worker, which has its own font set. `app/globals.css` names the same
 * file in its `@font-face` rule: CSS cannot import this constant, so a renamed file needs both changed.
 */
const SORA_FONT_URL = "/fonts/sora-latin.3dc379dc.woff2";

function toBars(candles: readonly ChartCandle[]): Bar[] {
  return candles.map((candle) => ({ ...candle, time: candle.time * MS_PER_SECOND }));
}

/** Candles of one pool on @angler-network/charts, in the theme's colors. The widget is made once, then fed on every change. */
export function PoolChart({ candles, intervalLabel, loading }: PoolChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [widget, setWidget] = useState<ChartWidget | null>(null);
  const [state, setState] = useState<ChartState>("loading");
  const [described, setDescribed] = useState<{ facts: ChartFacts | null; candles: readonly ChartCandle[] } | null>(
    null,
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let made: ChartWidget | null = null;
    let stopMinus: (() => void) | null = null;
    let cancelled = false;
    void import("@angler-network/charts").then(({ createChartWidget }) => {
      if (cancelled) return;
      made = createChartWidget(container, {
        toolbar: false,
        theme: anglerTheme(),
        fontUrl: SORA_FONT_URL,
        // The page writes the summary itself, in its own date format (below).
        accessibleSummary: false,
      });
      stopMinus = keepTrueMinus(container);
      // It fails to start when the browser has neither WebGPU nor WebGL2 (hardware acceleration off, a blocked GPU).
      made.ready.then(
        () => !cancelled && setState("ready"),
        (error: Error) => {
          console.warn("angler chart:", error.message);
          if (!cancelled) setState("error");
        },
      );
      setWidget(made);
    });
    return () => {
      cancelled = true;
      setWidget(null);
      stopMinus?.();
      made?.destroy();
    };
  }, []);

  useEffect(() => {
    widget?.setInterval(intervalLabel);
  }, [widget, intervalLabel]);

  useEffect(() => {
    if (!widget) return;
    widget.setOptions({ pricePrecision: pricePrecision(candles) });
    widget.setData(toBars(candles));
  }, [widget, candles]);

  useEffect(() => {
    if (!widget) return;
    let stopped = false;
    const read = () =>
      void widget.describe().then((facts) => {
        if (!stopped) setDescribed({ facts, candles });
      });
    read();
    const timer = window.setInterval(read, SUMMARY_REFRESH_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [widget, candles]);

  // A description read for earlier candles is not this chart's: until the next one, the candles speak for themselves.
  const facts = described?.candles === candles ? described.facts : null;
  const summary = chartSummary(summaryFacts(facts, candles, pricePrecision(candles)), `${intervalLabel} candles`);

  return (
    <div
      className="relative h-full w-full"
      role="group"
      aria-label="Pool price candles"
      aria-hidden={loading || undefined}
      data-candles={candles.length}
    >
      <div ref={containerRef} data-chart={state} className="absolute inset-0" />
      <p className="sr-only">{summary}</p>
      {state === "error" && (
        <div className="absolute inset-0 z-10">
          <CloseLineChart candles={candles} />
        </div>
      )}
    </div>
  );
}
