import { SolanaSignAndSendTransaction, SolanaSignTransaction } from "@solana/wallet-standard-features";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { getBase58Decoder, getBase64Encoder } from "@solana/kit";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signedTransaction } from "@/tests/support/signed-transaction";
import { chooseSendPath, signAndSendSwap } from "./wallet-send";

let signed: { base64: string; signature: string; bytes: Uint8Array };

beforeAll(async () => {
  const tx = await signedTransaction();
  signed = { ...tx, bytes: new Uint8Array(getBase64Encoder().encode(tx.base64)) };
});
const SIGNATURE = new Uint8Array(64).fill(1);
const SIGNATURE_BASE58 = getBase58Decoder().decode(SIGNATURE);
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
    ["lists both: the wallet signs and sends", BOTH, BOTH, "signAndSendTransaction"],
    [
      "lists only signTransaction: it signs, our server sends",
      [SolanaSignTransaction],
      [SolanaSignTransaction],
      "signTransaction",
    ],
    [
      "lists only signAndSendTransaction",
      [SolanaSignAndSendTransaction],
      [SolanaSignAndSendTransaction],
      "signAndSendTransaction",
    ],
    ["lists both but the account only signTransaction", BOTH, [SolanaSignTransaction], "signTransaction"],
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
  const confirm = vi.fn(async (signature: string) => `confirmed:${signature}`);
  const landing = { relay, confirm };

  beforeEach(() => {
    relay.mockClear();
    confirm.mockClear();
  });

  it("has the wallet sign and send when it can, then only reads the signature on our RPC", async () => {
    const { wallet, signTransaction, signAndSendTransaction } = fakeWallet(BOTH);
    const result = await signAndSendSwap({
      wallet,
      account: accountListing(BOTH),
      transactionBase64: UNSIGNED_BASE64,
      landing,
    });
    expect(signAndSendTransaction).toHaveBeenCalledOnce();
    expect(Array.from(signAndSendTransaction.mock.calls[0]?.[0]?.transaction ?? [])).toEqual([1, 2, 3]);
    expect(signTransaction).not.toHaveBeenCalled();
    expect(relay).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledExactlyOnceWith(SIGNATURE_BASE58);
    expect(result).toBe(`confirmed:${SIGNATURE_BASE58}`);
  });

  it("falls back to signing only for a wallet that cannot send, and hands the signed bytes unchanged to our server with their signature", async () => {
    const { wallet, signTransaction, signAndSendTransaction } = fakeWallet([SolanaSignTransaction]);
    const result = await signAndSendSwap({
      wallet,
      account: accountListing([SolanaSignTransaction]),
      transactionBase64: UNSIGNED_BASE64,
      landing,
    });
    expect(signTransaction).toHaveBeenCalledOnce();
    expect(Array.from(signTransaction.mock.calls[0]?.[0]?.transaction ?? [])).toEqual([1, 2, 3]);
    expect(signAndSendTransaction).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(result).toBe(`relayed:${signed.base64}:${signed.signature}`);
  });

  it("never asks the wallet a second time after it failed to send: no other path, no other version", async () => {
    const { wallet, signTransaction, signAndSendTransaction } = fakeWallet(BOTH);
    signAndSendTransaction.mockRejectedValueOnce(new Error("Unexpected error"));
    await expect(
      signAndSendSwap({ wallet, account: accountListing(BOTH), transactionBase64: UNSIGNED_BASE64, landing }),
    ).rejects.toThrow("Unexpected error");
    expect(signAndSendTransaction).toHaveBeenCalledOnce();
    expect(signTransaction).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(relay).not.toHaveBeenCalled();
  });

  it("does not send what the wallet returned without its signature", async () => {
    const { wallet, signTransaction } = fakeWallet([SolanaSignTransaction]);
    signTransaction.mockResolvedValueOnce([{ signedTransaction: new Uint8Array([9, 9, 9]) }]);
    await expect(
      signAndSendSwap({
        wallet,
        account: accountListing([SolanaSignTransaction]),
        transactionBase64: UNSIGNED_BASE64,
        landing,
      }),
    ).rejects.toThrow(/did not sign/);
    expect(relay).not.toHaveBeenCalled();
  });

  it("asks nothing of a wallet that can do neither", async () => {
    const { wallet } = fakeWallet([]);
    await expect(
      signAndSendSwap({ wallet, account: accountListing([]), transactionBase64: UNSIGNED_BASE64, landing }),
    ).rejects.toThrow(/cannot sign a swap/);
  });

  it.each([
    ["signAndSendTransaction", [SolanaSignAndSendTransaction]],
    ["signTransaction", [SolanaSignTransaction]],
  ] as const)(
    "says the user cancelled when the wallet refuses %s, and nothing is read or sent",
    async (_name, listed) => {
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
          signAndSendSwap({ wallet, account: accountListing(listed), transactionBase64: UNSIGNED_BASE64, landing }),
        ).rejects.toThrow("You cancelled in your wallet. Nothing was signed or sent.");
      }
      expect(confirm).not.toHaveBeenCalled();
      expect(relay).not.toHaveBeenCalled();
    },
  );

  it("leaves another wallet failure as it is: it does not say nothing was sent", async () => {
    const { wallet, signAndSendTransaction } = fakeWallet(BOTH);
    signAndSendTransaction.mockRejectedValueOnce(new Error("The wallet is locked."));
    await expect(
      signAndSendSwap({ wallet, account: accountListing(BOTH), transactionBase64: UNSIGNED_BASE64, landing }),
    ).rejects.toThrow("The wallet is locked.");
  });
});
