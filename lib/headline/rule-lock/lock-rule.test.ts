import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { RULE } from "@/tests/support/headline-helpers";
import { reportEnv } from "@/tests/support/report-env";
import { lockRule } from "./lock-rule";
import { MemoWriteError, writeMemo } from "./write-memo";

vi.mock("./write-memo", async (original) => ({
  ...(await original<typeof import("./write-memo")>()),
  writeMemo: vi.fn(),
}));

const KEY = JSON.stringify(Array.from({ length: 64 }, (_, index) => index));
const live = (env: Record<string, string> = {}) =>
  parseConfig({ ...reportEnv, DEMO_MODE: "false", COINGECKO_API_KEY: "fake", RULE_LOCK_SIGNER_KEY: KEY, ...env });
const write = vi.mocked(writeMemo);

beforeEach(() => {
  delete (globalThis as { headlineRuleLocks?: unknown }).headlineRuleLocks;
  write.mockReset();
});

describe("lockRule", () => {
  it.each([
    ["demo mode", parseConfig(reportEnv), /^Demo mode writes nothing on chain/],
    ["a server with no lock wallet", live({ RULE_LOCK_SIGNER_KEY: "" }), /no wallet for rule locks/],
  ])("leaves the rule unlocked in %s, and writes nothing", async (_name, config, reason) => {
    const lock = await lockRule(RULE, config);
    expect(lock).toMatchObject({ status: "not_locked", reason: expect.stringMatching(reason) });
    expect(write).not.toHaveBeenCalled();
  });

  it("writes the hash in a memo once, and reuses the lock for the same rule", async () => {
    write.mockResolvedValue("sig1");
    const first = await lockRule(RULE, live());
    expect(first).toMatchObject({ status: "locked", signature: "sig1", reused: false });
    expect(write).toHaveBeenCalledWith(`angler-fills rule-lock v1 sha256:${first.hash}`, expect.anything());
    expect(await lockRule(RULE, live())).toMatchObject({ status: "locked", signature: "sig1", reused: true });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("shows the result as not locked when the memo fails, and tries again on the next run", async () => {
    write.mockRejectedValueOnce(new MemoWriteError("The memo was not confirmed in time.")).mockResolvedValue("sig2");
    expect(await lockRule(RULE, live())).toMatchObject({
      status: "not_locked",
      reason: "The memo was not confirmed in time. The rule is not locked.",
    });
    expect(await lockRule(RULE, live())).toMatchObject({ status: "locked", signature: "sig2" });
  });

  it("stops writing new locks at the daily cap, and starts again the next UTC day", async () => {
    write.mockResolvedValue("sig");
    const config = live({ RULE_LOCK_MAX_PER_DAY: "1" });
    const day = new Date("2026-12-12T10:00:00Z");
    await lockRule(RULE, config, day);
    expect(await lockRule({ ...RULE, sizeUsd: "2000" }, config, day)).toMatchObject({ status: "not_locked" });
    const next = new Date("2026-12-13T00:00:01Z");
    expect(await lockRule({ ...RULE, sizeUsd: "2000" }, config, next)).toMatchObject({ status: "locked" });
  });
});
