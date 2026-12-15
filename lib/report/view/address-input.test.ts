import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { readAddressInput } from "./address-input";

const ADDRESS = sampleAddress(9);

describe("readAddressInput", () => {
  it.each([
    ["an address", ADDRESS, { kind: "address", address: ADDRESS }],
    [
      "an address with the spaces and the line break of a paste",
      `  ${ADDRESS}\n`,
      { kind: "address", address: ADDRESS },
    ],
    ["the first of a repeated field", [ADDRESS, "x"], { kind: "address", address: ADDRESS }],
    ["nothing", undefined, { kind: "empty" }],
    ["only spaces", "   ", { kind: "empty" }],
    ["a word", "hello", { kind: "invalid", text: "hello" }],
    ["an address cut short", ADDRESS.slice(0, -1), { kind: "invalid", text: ADDRESS.slice(0, -1) }],
    [
      "a link to a report",
      `https://fills.angler.network/report/${ADDRESS}`,
      { kind: "invalid", text: `https://fills.angler.network/report/${ADDRESS}` },
    ],
  ])("reads %s", (_name, value, expected) => {
    expect(readAddressInput(value)).toEqual(expected);
  });
});
