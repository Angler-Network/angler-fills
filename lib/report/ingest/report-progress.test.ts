import { afterEach, describe, expect, it } from "vitest";
import { finishProgress, readProgress, trackProgress } from "./report-progress";

describe("report progress", () => {
  afterEach(() => finishProgress("wallet"));

  it("follows a build from its first step to its end, and is idle for a wallet nobody builds", () => {
    expect(readProgress("wallet").step).toBe("idle");
    const progress = trackProgress("wallet");
    expect(readProgress("wallet").step).toBe("trades");
    progress.set({ step: "fees", tradesRead: 4, feesTotal: 3 });
    progress.increment("feesRead");
    progress.increment("feesRead");
    expect(readProgress("wallet")).toEqual({ step: "fees", tradesRead: 4, feesRead: 2, feesTotal: 3, swapsPriced: 0 });
    finishProgress("wallet");
    expect(readProgress("wallet").step).toBe("idle");
    progress.increment("swapsPriced");
    expect(readProgress("wallet").step).toBe("idle");
  });
});
