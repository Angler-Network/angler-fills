import Decimal from "decimal.js";
import { describe, expect, it, vi } from "vitest";
import { formatRate } from "@/lib/shared/format";
import { backtestQuerySchema, backtestResponseSchema } from "@/lib/headline/schema/api";
import { featureOf } from "@/lib/landing/featured-rule";
import { findingOf } from "@/lib/landing/figures";
import { EXAMPLE, useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, getRequest } from "./support/routes";

const PATH = "/api/headline/backtest";
/** The route sends decimals at 12 significant digits; the landing reads the kept answer before that rounding. */
const ROUNDING = new Decimal("1e-9");

describe("the landing's featured rule", () => {
  it("shows the figures the backtest page gets for the rule its link opens", async () => {
    useDemoEnv();
    installUpstreams({});
    vi.resetModules();
    const { readLanding } = await import("@/lib/landing/read");
    const landing = await readLanding();
    const feature = landing.feature;
    expect(feature).not.toBeNull();
    if (feature === null) return;

    const link = new URL(landing.ruleHref, "https://x");
    expect(link.pathname).toBe("/headline");
    const query = Object.fromEntries(link.searchParams);
    const rule = backtestQuerySchema.parse(query);
    expect(rule).toEqual(feature.featured.rule);

    // No module reset: the route reads the backtest cache the landing filled.
    const { GET } = await import("@/app/api/headline/backtest/route");
    const page = backtestResponseSchema.parse((await answerOf(await GET(getRequest(PATH, query)))).body);
    const shown = findingOf(page, rule);
    expect(shown).not.toBeNull();
    if (shown === null) return;

    expect({ n: feature.finding.n, symbol: feature.finding.symbol }).toEqual({ n: shown.n, symbol: shown.symbol });
    for (const key of ["medianMoveBps", "medianCostBps"] as const) {
      expect(new Decimal(feature.finding[key]).minus(shown[key]).abs().lt(ROUNDING), key).toBe(true);
      expect(formatRate(feature.finding[key])).toBe(formatRate(shown[key]));
    }
    expect(feature.finding.provenance.readAt).toBe(page.provenance.readAt);

    const again = featureOf({ rule, response: page }, Number(EXAMPLE["HEADLINE_MIN_TRADES"]));
    expect(again.kind).toBe(feature.featured.kind);
    if (again.kind === "guard" && feature.featured.kind === "guard") {
      expect(again.blocked).toBe(feature.featured.blocked);
      expect(new Decimal(again.avoidedLossUsd).minus(feature.featured.avoidedLossUsd).abs().lt(ROUNDING)).toBe(true);
    }
  });
});
