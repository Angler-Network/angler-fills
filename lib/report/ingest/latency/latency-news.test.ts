import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnglerError } from "@/lib/angler/errors";
import { readRecordedManifest } from "@/lib/coingecko/recording/manifest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { readNews, unavailableReason } from "./latency-news";

vi.mock("@/lib/coingecko/recording/manifest", () => ({ readRecordedManifest: vi.fn() }));

const demo = parseConfig(reportEnv);
const WINDOW = { from: "2026-11-09T12:00", to: "2026-12-08T12:00" };
const manifestWith = (news: unknown) => vi.mocked(readRecordedManifest).mockResolvedValue({ news } as never);

beforeEach(() => vi.mocked(readRecordedManifest).mockReset());

describe("readNews in demo mode", () => {
  it("is a fixture error when the recording holds no news", async () => {
    manifestWith(null);
    const error = await readNews(["AAA"], demo, WINDOW).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AnglerError);
    expect(unavailableReason(error)).toBe("no_news_recording");
  });

  it("asks for the window the news was recorded for, not the report's", async () => {
    manifestWith({ window: { from: "2026-11-09T10:35:54.421Z", to: "2026-12-08T10:35:54.421Z" }, coins: [] });
    const error = await readNews(["aaa"], demo, WINDOW).catch((caught: unknown) => caught);
    expect(String((error as Error).message)).toContain("from=2026-11-09T10%3A35%3A54.421Z");
    expect(String((error as Error).message)).toContain("coin=AAA");
    expect(unavailableReason(error)).toBe("no_news_recording");
  });

  it("reads nothing, and needs no recording, when there is no symbol", async () => {
    manifestWith(null);
    await expect(readNews([], demo, WINDOW)).resolves.toMatchObject({ byCoin: new Map() });
    expect(readRecordedManifest).not.toHaveBeenCalled();
  });
});

describe("unavailableReason", () => {
  it("names the news failures and lets every other failure stop the report", () => {
    expect(unavailableReason(new AnglerError("config", "/v1/news", "no key"))).toBe("no_angler_key");
    expect(unavailableReason(new AnglerError("rate_limit", "/v1/news", "slow down", 429))).toBe("news_failed");
    expect(unavailableReason(new Error("boom"))).toBeNull();
  });
});
