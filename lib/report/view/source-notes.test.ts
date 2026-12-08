import { describe, expect, it } from "vitest";
import type { Latency } from "@/lib/report/ingest/latency-schema";
import { rpcLimitedText, unreadNewsText } from "./source-notes";

const ready = (unread: string[]) =>
  ({
    status: "ready",
    news: { unreadCoins: unread.map((symbol) => ({ symbol, reason: "rate_limited" })) },
  }) as unknown as Latency;

describe("the notes a source line adds when part of its figures were not read", () => {
  it.each([
    [0, undefined],
    [1, "1 transaction not read (RPC limited)"],
    [3, "3 transactions not read (RPC limited)"],
  ])("says how many transactions the RPC did not serve: %s", (count, text) => {
    expect(rpcLimitedText(count)).toBe(text);
  });

  it.each([
    ["no coin unread", ready([]), undefined],
    ["one coin unread", ready(["JUP"]), "news of 1 coin not read: JUP"],
    ["two coins unread", ready(["JUP", "RAY"]), "news of 2 coins not read: JUP, RAY"],
    [
      "news unavailable (the section says why)",
      { status: "unavailable", reason: "no_key" } as unknown as Latency,
      undefined,
    ],
  ])("names the coins whose news was not read: %s", (_name, latency, text) => {
    expect(unreadNewsText(latency)).toBe(text);
  });
});
