import type { Page } from "@playwright/test";

export const SIGN_TRANSACTION = "solana:signTransaction";
export const SIGN_AND_SEND_TRANSACTION = "solana:signAndSendTransaction";
export const MOCK_WALLET_NAME = "Mock Wallet";
export const MOCK_WALLET_ADDRESS = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
export const USER_REJECTED = "User rejected the request.";
/** 64 bytes, as long as a Solana signature. The wallet writes them into the transaction, or returns them from signAndSend. */
export const SIGNATURE_BYTES: readonly number[] = Array.from({ length: 64 }, (_, index) => index + 1);

export type MockWalletOptions = {
  /** The Solana features the wallet and its account list. */
  features: readonly (typeof SIGN_TRANSACTION | typeof SIGN_AND_SEND_TRANSACTION)[];
  /** The first this many signing prompts are cancelled by the user. */
  cancelFirst: number;
};

/** Registers a Wallet Standard wallet in the page before the app starts. `window.mockWalletPrompts` counts its signing prompts. */
export async function installMockWallet(page: Page, options: MockWalletOptions): Promise<void> {
  await page.addInitScript(
    ({ features, cancelFirst, address, name, rejection, signature, signCall, sendCall }) => {
      let prompts = 0;
      Object.defineProperty(window, "mockWalletPrompts", { get: () => prompts });
      const prompt = () => {
        prompts += 1;
        if (prompts <= cancelFirst) throw new Error(rejection);
      };
      const supportedTransactionVersions = ["legacy", 0];
      const account = {
        address,
        publicKey: new Uint8Array(32),
        chains: ["solana:mainnet"],
        features: [...features],
      };
      // Like Phantom: the wallet lists no account before the user connects, and lists it after.
      let connected: unknown[] = [];
      const listeners = new Set<(change: { accounts: unknown[] }) => void>();
      const setConnected = (accounts: unknown[]) => {
        connected = accounts;
        listeners.forEach((listener) => listener({ accounts }));
      };
      const requireMainnet = (chain: string) => {
        if (chain !== "solana:mainnet") throw new Error(`The wallet does not sign on ${chain}.`);
      };
      const walletFeatures: Record<string, unknown> = {
        "standard:connect": {
          version: "1.0.0",
          connect: async () => {
            setConnected([account]);
            return { accounts: connected };
          },
        },
        "standard:disconnect": { version: "1.0.0", disconnect: async () => setConnected([]) },
        "standard:events": {
          version: "1.0.0",
          on: (_event: string, listener: (change: { accounts: unknown[] }) => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
        },
      };
      if (features.includes(signCall)) {
        walletFeatures[signCall] = {
          version: "1.0.0",
          supportedTransactionVersions,
          signTransaction: async ({ transaction, chain }: { transaction: Uint8Array; chain: string }) => {
            requireMainnet(chain);
            prompt();
            const signed = new Uint8Array(transaction);
            // Wire format: one byte for the signature count, then the 64 bytes of the fee payer's signature.
            signed.set(signature, 1);
            return [{ signedTransaction: signed }];
          },
        };
      }
      if (features.includes(sendCall)) {
        walletFeatures[sendCall] = {
          version: "1.0.0",
          supportedTransactionVersions,
          signAndSendTransaction: async ({ chain }: { chain: string }) => {
            requireMainnet(chain);
            prompt();
            return [{ signature: new Uint8Array(signature) }];
          },
        };
      }
      const wallet = {
        version: "1.0.0",
        name,
        icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
        chains: ["solana:mainnet"],
        features: walletFeatures,
        get accounts() {
          return connected;
        },
      };
      const register = ({ register: add }: { register: (wallet: unknown) => void }) => add(wallet);
      window.dispatchEvent(
        new CustomEvent("wallet-standard:register-wallet", { detail: register, bubbles: false, composed: false }),
      );
      window.addEventListener("wallet-standard:app-ready", (event) => register((event as CustomEvent).detail));
    },
    {
      cancelFirst: options.cancelFirst,
      features: [...options.features] as string[],
      address: MOCK_WALLET_ADDRESS,
      name: MOCK_WALLET_NAME,
      rejection: USER_REJECTED,
      signature: SIGNATURE_BYTES,
      signCall: SIGN_TRANSACTION,
      sendCall: SIGN_AND_SEND_TRANSACTION,
    },
  );
}

export function promptCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { mockWalletPrompts: number }).mockWalletPrompts);
}
