import { SolanaSignAndSendTransaction, SolanaSignTransaction } from "@solana/wallet-standard-features";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { getBase64Encoder } from "@solana/kit";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { signedTransaction } from "@/lib/test/signed-transaction";
import { chooseSendPath, signAndSendSwap } from "./wallet-send";

let signed: { base64: string; signature: string; bytes: Uint8Array };

beforeAll(async () => {
  const tx = await signedTransaction();
  signed = { ...tx, bytes: new Uint8Array(getBase64Encoder().encode(tx.base64)) };
});
const SIGNATURE = new Uint8Array(64).fill(1);
const UNSIGNED_BASE64 = "AQID";

type FeatureName = typeof SolanaSignTransaction | typeof SolanaSignAndSendTransaction;

function fakeWallet(listed: readonly FeatureName[], versions: readonly (number | string)[] = [0]) {
  const signTransaction = vi.fn(async (_input: { transaction: Uint8Array }) => [{ signedTransaction: signed.bytes }]);
  const signAndSendTransaction = vi.fn(async (_input: { transaction: Uint8Array }) => [{ signature: SIGNATURE }]);
  const all = {
    [SolanaSignTransaction]: { version: "1.0.0", supportedTransactionVersions: versions, signTransaction },
    [SolanaSignAndSendTransaction]: {
      version: "1.0.0",
      supportedTransactionVersions: versions,
      signAndSendTransaction,
    },
  };
  const features = Object.fromEntries(listed.map((name) => [name, all[name]]));
  return { wallet: { name: "Test", features } as unknown as Wallet, signTransaction, signAndSendTransaction };
}

function accountListing(features: readonly FeatureName[]): WalletAccount {
  return { address: "A", publicKey: new Uint8Array(32), chains: ["solana:mainnet"], features } as WalletAccount;
}

const BOTH = [SolanaSignTransaction, SolanaSignAndSendTransaction] as const;

describe("how a swap leaves the wallet", () => {
  it.each([
    ["lists both", BOTH, BOTH, "signTransaction"],
    ["lists only signTransaction", [SolanaSignTransaction], [SolanaSignTransaction], "signTransaction"],
    [
      "lists only signAndSendTransaction",
      [SolanaSignAndSendTransaction],
      [SolanaSignAndSendTransaction],
      "signAndSendTransaction",
    ],
    [
      "lists both but the account only signAndSendTransaction",
      BOTH,
      [SolanaSignAndSendTransaction],
      "signAndSendTransaction",
    ],
    ["lists none", [], [], null],
  ] as const)("a wallet that %s", (_name, walletFeatures, accountFeatures, expected) => {
    const { wallet } = fakeWallet(walletFeatures);
    expect(chooseSendPath(wallet, accountListing(accountFeatures).features)).toBe(expected);
  });

  it("does not take a wallet that signs only legacy transactions: a Jupiter swap is version 0", () => {
    expect(chooseSendPath(fakeWallet(BOTH, ["legacy"]).wallet)).toBeNull();
  });
});

describe("signing and sending a swap", () => {
  const relay = vi.fn(async (signedBase64: string, signature: string) => `relayed:${signedBase64}:${signature}`);

  it("has the wallet only sign when it can, and hands the signed bytes unchanged to our server with their signature", async () => {
    const { wallet, signTransaction, signAndSendTransaction } = fakeWallet(BOTH);
    const result = await signAndSendSwap({
      wallet,
      account: accountListing(BOTH),
      transactionBase64: UNSIGNED_BASE64,
      relay,
    });
    expect(signTransaction).toHaveBeenCalledOnce();
    expect(signAndSendTransaction).not.toHaveBeenCalled();
    expect(Array.from(signTransaction.mock.calls[0]?.[0]?.transaction ?? [])).toEqual([1, 2, 3]);
    expect(result).toBe(`relayed:${signed.base64}:${signed.signature}`);
  });

  it("falls back to the wallet sending the swap itself when it cannot only sign, and does not use our server", async () => {
    relay.mockClear();
    const { wallet, signTransaction, signAndSendTransaction } = fakeWallet([SolanaSignAndSendTransaction]);
    const signature = await signAndSendSwap({
      wallet,
      account: accountListing([SolanaSignAndSendTransaction]),
      transactionBase64: UNSIGNED_BASE64,
      relay,
    });
    expect(signAndSendTransaction).toHaveBeenCalledOnce();
    expect(signTransaction).not.toHaveBeenCalled();
    expect(relay).not.toHaveBeenCalled();
    expect(signature).toMatch(/^[1-9A-HJ-NP-Za-km-z]{80,90}$/);
  });

  it("does not send what the wallet returned without its signature", async () => {
    relay.mockClear();
    const { wallet, signTransaction } = fakeWallet(BOTH);
    signTransaction.mockResolvedValueOnce([{ signedTransaction: new Uint8Array([9, 9, 9]) }]);
    await expect(
      signAndSendSwap({ wallet, account: accountListing(BOTH), transactionBase64: UNSIGNED_BASE64, relay }),
    ).rejects.toThrow(/did not sign/);
    expect(relay).not.toHaveBeenCalled();
  });

  it("asks nothing of a wallet that can do neither", async () => {
    const { wallet } = fakeWallet([]);
    await expect(
      signAndSendSwap({ wallet, account: accountListing([]), transactionBase64: UNSIGNED_BASE64, relay }),
    ).rejects.toThrow(/cannot sign a swap/);
  });

  it.each([
    ["signTransaction", [SolanaSignTransaction]],
    ["signAndSendTransaction", [SolanaSignAndSendTransaction]],
  ] as const)("says the user cancelled when the wallet refuses %s", async (_name, listed) => {
    const { wallet, signTransaction, signAndSendTransaction } = fakeWallet(listed);
    const refusals = [
      new Error("User rejected the request."),
      Object.assign(new Error("x"), { code: 4001 }),
      new Error("Transaction cancelled"),
    ];
    for (const refusal of refusals) {
      signTransaction.mockRejectedValueOnce(refusal);
      signAndSendTransaction.mockRejectedValueOnce(refusal);
      await expect(
        signAndSendSwap({ wallet, account: accountListing(listed), transactionBase64: UNSIGNED_BASE64, relay }),
      ).rejects.toThrow("You cancelled in your wallet. Nothing was signed or sent.");
    }
  });

  it("leaves another wallet failure as it is: it does not say nothing was sent", async () => {
    const { wallet, signTransaction } = fakeWallet(BOTH);
    signTransaction.mockRejectedValueOnce(new Error("The wallet is locked."));
    await expect(
      signAndSendSwap({ wallet, account: accountListing(BOTH), transactionBase64: UNSIGNED_BASE64, relay }),
    ).rejects.toThrow("The wallet is locked.");
  });
});
