import { describe, expect, it } from "vitest";
import { collectReadTime, recordReadAt } from "./read-time";

const sent = (at: string) => new Date(at);

describe("collectReadTime", () => {
  it("is the oldest time Coingecko sent among the reads of one answer: the figures are as old as that", async () => {
    const { upstreamReadAt, newestReadAt } = await collectReadTime(async () => {
      recordReadAt(sent("2026-12-08T15:03:15Z"));
      recordReadAt(sent("2026-12-08T15:02:40Z"));
      recordReadAt(sent("2026-12-08T15:03:50Z"));
    });
    expect(upstreamReadAt?.toISOString()).toBe("2026-12-08T15:02:40.000Z");
    expect(newestReadAt?.toISOString()).toBe("2026-12-08T15:03:50.000Z");
  });

  it("is null when no answer was fetched, so the answer counts as read when it was served", async () => {
    const { upstreamReadAt } = await collectReadTime(async () => undefined);
    expect(upstreamReadAt).toBeNull();
  });

  it("keeps two answers apart that are read at the same time", async () => {
    const times = await Promise.all(
      ["2026-12-08T15:00:00Z", "2026-12-08T16:00:00Z"].map((at) =>
        collectReadTime(async () => {
          await Promise.resolve();
          recordReadAt(sent(at));
        }),
      ),
    );
    expect(times.map((time) => time.upstreamReadAt?.toISOString())).toEqual([
      "2026-12-08T15:00:00.000Z",
      "2026-12-08T16:00:00.000Z",
    ]);
  });
});
