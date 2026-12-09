import { describe, expect, it } from "vitest";
import { collectReadTime, recordReadTime } from "./read-time";

const answer = (sentAt?: string) => new Response("{}", { headers: sentAt === undefined ? {} : { date: sentAt } });

describe("collectReadTime", () => {
  it("is the oldest time Coingecko sent among the reads of one answer: the figures are as old as that", async () => {
    const { upstreamReadAt, newestReadAt } = await collectReadTime(async () => {
      recordReadTime(answer("Tue, 08 Dec 2026 15:03:15 GMT"));
      recordReadTime(answer("Tue, 08 Dec 2026 15:02:40 GMT"));
      recordReadTime(answer("Tue, 08 Dec 2026 15:03:50 GMT"));
    });
    expect(upstreamReadAt?.toISOString()).toBe("2026-12-08T15:02:40.000Z");
    expect(newestReadAt?.toISOString()).toBe("2026-12-08T15:03:50.000Z");
  });

  it.each([
    ["an answer with no Date header", answer()],
    ["an answer with a Date that is not a date", answer("yesterday")],
  ])("is null for %s, so the answer counts as read when it was served", async (_name, response) => {
    const { upstreamReadAt } = await collectReadTime(async () => recordReadTime(response));
    expect(upstreamReadAt).toBeNull();
  });

  it("keeps two answers apart that are read at the same time", async () => {
    const times = await Promise.all(
      ["Tue, 08 Dec 2026 15:00:00 GMT", "Tue, 08 Dec 2026 16:00:00 GMT"].map((sent) =>
        collectReadTime(async () => {
          await Promise.resolve();
          recordReadTime(answer(sent));
        }),
      ),
    );
    expect(times.map((time) => time.upstreamReadAt?.toISOString())).toEqual([
      "2026-12-08T15:00:00.000Z",
      "2026-12-08T16:00:00.000Z",
    ]);
  });
});
