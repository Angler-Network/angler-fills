import { describe, expect, it } from "vitest";
import type { TimelineStep } from "@/lib/headline/timeline/timeline";
import { actedText, formatStepSeconds, timelineItems } from "./timeline-view";

const step = (key: TimelineStep["key"], at: string | null, moveBps: string | null): TimelineStep => ({
  key,
  at,
  secondsFromPrevious: null,
  secondsFromPublished: null,
  price: at === null ? null : { price: "1", rule: "prev_close", candleTimestamp: 0, ageSeconds: 0 },
  moveBps,
});

describe("timeline texts", () => {
  it.each([
    ["6.2", "6.2 s"],
    ["0.04", "0.0 s"],
    ["59.94", "59.9 s"],
    ["162.026", "2 min 42 s"],
  ])("prints %s seconds as %s", (seconds, text) => {
    expect(formatStepSeconds(seconds)).toBe(text);
  });

  it("says how long after Angler received the item the order was sent, and the move by then", () => {
    const steps = [
      step("published", "2026-12-12T12:00:00.000Z", "0"),
      step("received", "2026-12-12T12:00:40.500Z", "3"),
      step("matched", "2026-12-12T12:00:44.000Z", "5"),
      step("sent", "2026-12-12T12:00:46.700Z", "41"),
      step("landed", null, null),
    ];
    expect(actedText(steps)).toBe(
      "Sent 6.2 s after Angler received the item; the price had moved +41.00 bps since the publisher's time.",
    );
    expect(timelineItems(steps).at(-1)).toMatchObject({ timeText: "not recorded", moveText: "–" });
  });

  it("names the entry moment as the entry candle's close, the time the entry price is known", () => {
    // The candle opening 09:37 closes 09:38: the timeline's entry is 09:38, the candle card says it opens at 09:37.
    const steps = [
      step("received", "2026-06-28T09:36:01.300Z", "4.36"),
      step("entry", "2026-06-28T09:38:00.000Z", "-9.43"),
    ];
    expect(timelineItems(steps).at(-1)).toMatchObject({
      label: "Entry price, at the entry candle's close",
      timeText: "28 Jun 2026, 09:38:00.0 UTC",
    });
  });
});
