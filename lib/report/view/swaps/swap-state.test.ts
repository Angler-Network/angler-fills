import { describe, expect, it } from "vitest";
import { computeSwapCost } from "../../../shared/market/swap-cost";
import { marketData, PARAMS, swap } from "@/tests/support/report-helpers";
import { groupLegs } from "./swap-groups";
import { groupFeeNote, groupState } from "./swap-state";
import { sampleReport } from "@/tests/support/report-sample";

const unpricedNoFee = computeSwapCost(
  swap({ txSignature: "sig-unpriced-no-fee", networkFeeLamports: null, networkFeeRpcLimited: true }),
  marketData({ soldCandles: [] }),
  PARAMS,
);
const groups = groupLegs([...sampleReport().rows, unpricedNoFee]);

describe("swap line fee note", () => {
  it.each([
    {
      signature: "sig-no-fee",
      note: "The network fee of this swap could not be read, so its cost leaves the fee out",
      state: "Priced",
    },
    {
      signature: "sig-unpriced-no-fee",
      note: "The network fee of this swap could not be read",
      state: "No market price",
    },
    { signature: "sig-small-buy", note: null, state: "Priced" },
    { signature: "sig-thin-sell", note: null, state: "Thin pool" },
    { signature: "sig-no-price", note: null, state: "No market price" },
  ])("$signature: note $note, state $state", ({ signature, note, state }) => {
    const group = groups.find((item) => item.signature === signature);
    if (group === undefined) throw new Error(`the sample has ${signature}`);
    expect(groupFeeNote(group)).toBe(note);
    expect(groupState(group).label).toBe(state);
  });
});
