import { describe, expect, it } from "vitest";
import { sampleSignature } from "@/lib/test/solana-samples";
import { transactionFixturePath } from "./transaction-fixtures";

describe("transactionFixturePath", () => {
  it("maps a signature to one file under solana/", () => {
    expect(transactionFixturePath(sampleSignature(1), "/f")).toBe(`/f/solana/${sampleSignature(1)}.json`);
  });

  it.each([
    "../../etc/passwd",
    `${sampleSignature(1)}/../x`,
    "a/b",
    "",
    "0x62cea982714040d1e3ccbbb7b34f2038b21ad8f0807f38ab5b649937328f2e21",
  ])("refuses %j, which is not a base58 signature", (bad) => {
    expect(() => transactionFixturePath(bad, "/f")).toThrowError(/signature/);
  });
});
