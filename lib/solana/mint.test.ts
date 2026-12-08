import { afterEach, describe, expect, it, vi } from "vitest";
import { getMintInfo, NotAMintError } from "./mint";

const CONFIG = { solanaRpcUrl: "https://rpc.example.test/", upstreamTimeoutMs: 1000 };
const MINT = "SNDKbwMUQvZhnLnxLduradgLHG5KrPuKwpnrkkGRhfH";

afterEach(() => vi.unstubAllGlobals());

function mintAccount(extensions: unknown[] | undefined) {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      context: { slot: 1 },
      value: {
        data: { program: "spl-token-2022", space: 300, parsed: { type: "mint", info: { decimals: 6, extensions } } },
        executable: false,
        lamports: 1,
        owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
        rentEpoch: 0,
      },
    },
  };
}

function answer(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(body)),
  );
}

// The extension as the live RPC answered for a tokenized stock on 8 December 2026.
const SCALED = {
  extension: "scaledUiAmountConfig",
  state: {
    authority: "umtnrdLnVDfqXgm9iTnU1jFphfEgYMTJRSgryahGWky",
    multiplier: "8.000000606916512",
    newMultiplier: "8.000000606916512",
    newMultiplierEffectiveTimestamp: 0,
  },
};

describe("getMintInfo", () => {
  it("reads the decimals and the scaled UI amount extension, with the time it was read", async () => {
    answer(mintAccount([{ extension: "metadataPointer", state: {} }, SCALED]));
    const info = await getMintInfo(MINT, CONFIG);
    expect(info.decimals).toBe(6);
    expect(info.scaledUi).toMatchObject({
      multiplier: "8.000000606916512",
      newMultiplier: "8.000000606916512",
      newMultiplierEffectiveTimestamp: 0,
    });
    expect(Number.isNaN(Date.parse(info.scaledUi?.readAt ?? ""))).toBe(false);
  });

  it.each([
    ["a mint with no extensions", undefined],
    ["a Token-2022 mint with other extensions", [{ extension: "transferFeeConfig", state: {} }]],
  ])("has no multiplier for %s", async (_name, extensions) => {
    answer(mintAccount(extensions));
    await expect(getMintInfo(MINT, CONFIG)).resolves.toEqual({ decimals: 6, scaledUi: null });
  });

  it("does not guess when the extension cannot be read: a token it would show in the wrong unit is not shown", async () => {
    answer(mintAccount([{ extension: "scaledUiAmountConfig", state: { multiplier: "nope" } }]));
    await expect(getMintInfo(MINT, CONFIG)).rejects.toThrow();
  });

  it("says an account that is not a mint is not one", async () => {
    answer({ jsonrpc: "2.0", id: 1, result: { context: { slot: 1 }, value: null } });
    await expect(getMintInfo(MINT, CONFIG)).rejects.toBeInstanceOf(NotAMintError);
  });
});
