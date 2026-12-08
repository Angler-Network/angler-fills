import { getBase58Decoder, getBase64Decoder, getBase64Encoder } from "@solana/kit";
import {
  SolanaSignAndSendTransaction,
  SolanaSignTransaction,
  type SolanaSignAndSendTransactionFeature,
  type SolanaSignTransactionFeature,
} from "@solana/wallet-standard-features";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { signatureOfTransaction } from "./signature";
import { SOLANA_CHAIN } from "./tokens";

// Jupiter returns version 0 transactions (address lookup tables), which a legacy-only wallet cannot sign.
const REQUIRED_TRANSACTION_VERSION = 0;
const SEND_COMMITMENT = "confirmed";

const USER_REJECTED_CODE = 4001;
const REJECTION_WORDS = /reject|declin|denied|cancel/i;
const CANCELLED = "You cancelled in your wallet. Nothing was signed or sent.";

/** Wallets say "no" in their own words: the EIP-1193 code 4001, or a message such as "User rejected the request." */
function isUserRejection(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === USER_REJECTED_CODE) return true;
  return error instanceof Error && REJECTION_WORDS.test(error.message);
}

/** The wallet's own refusal becomes one plain sentence; any other failure is left as it is. */
async function askWallet<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    throw isUserRejection(error) ? new Error(CANCELLED) : error;
  }
}

/**
 * Sends the bytes a wallet signed through our own server and returns the signature. It gets the signature of those bytes
 * too: the page holds them, so it can name the transaction whatever the server's answer turns out to be.
 */
export type Relay = (signedTransactionBase64: string, signature: string) => Promise<string>;

type SendFeatureName = typeof SolanaSignTransaction | typeof SolanaSignAndSendTransaction;

function offers(wallet: Wallet, name: SendFeatureName, accountFeatures: readonly string[] | undefined): boolean {
  if (!(name in wallet.features)) return false;
  if (accountFeatures && !accountFeatures.includes(name)) return false;
  const feature = wallet.features[name] as { supportedTransactionVersions: readonly unknown[] };
  return feature.supportedTransactionVersions.includes(REQUIRED_TRANSACTION_VERSION);
}

/**
 * How a swap leaves this wallet. `solana:signTransaction` is preferred: the wallet only signs, and our server simulates
 * and sends it with the preflight on, which is what lets Phantom predict the outcome. A wallet that only lists
 * `solana:signAndSendTransaction` sends the swap itself. Without `accountFeatures` the wallet's own list decides (before
 * it is connected); with them, the connected account must list the feature too.
 */
export function chooseSendPath(
  wallet: Wallet,
  accountFeatures?: readonly string[],
): "signTransaction" | "signAndSendTransaction" | null {
  if (offers(wallet, SolanaSignTransaction, accountFeatures)) return "signTransaction";
  if (offers(wallet, SolanaSignAndSendTransaction, accountFeatures)) return "signAndSendTransaction";
  return null;
}

/** An account the wallet lets this app use on mainnet to sign a swap. */
export function canSignSwap(account: WalletAccount): boolean {
  return (
    account.chains.includes(SOLANA_CHAIN) &&
    (account.features.includes(SolanaSignTransaction) || account.features.includes(SolanaSignAndSendTransaction))
  );
}

type SignAndSendInput = {
  wallet: Wallet;
  account: WalletAccount;
  /** The unsigned swap exactly as the server built and simulated it. It is never changed after the wallet signs. */
  transactionBase64: string;
  relay: Relay;
};

/** Has the wallet sign the swap and gets it sent. Returns the base58 signature. */
export async function signAndSendSwap({
  wallet,
  account,
  transactionBase64,
  relay,
}: SignAndSendInput): Promise<string> {
  const path = chooseSendPath(wallet, account.features);
  const transaction = new Uint8Array(getBase64Encoder().encode(transactionBase64));
  if (path === "signTransaction") {
    const feature = (wallet.features as SolanaSignTransactionFeature)[SolanaSignTransaction];
    const [output] = await askWallet(() => feature.signTransaction({ account, chain: SOLANA_CHAIN, transaction }));
    if (!output) throw new Error("The wallet returned no signed transaction.");
    let signature: string;
    try {
      signature = signatureOfTransaction(output.signedTransaction);
    } catch {
      throw new Error("The wallet returned a transaction it did not sign.");
    }
    return relay(getBase64Decoder().decode(output.signedTransaction), signature);
  }
  if (path === "signAndSendTransaction") {
    const feature = (wallet.features as SolanaSignAndSendTransactionFeature)[SolanaSignAndSendTransaction];
    const [output] = await askWallet(() =>
      feature.signAndSendTransaction({
        account,
        chain: SOLANA_CHAIN,
        transaction,
        options: { commitment: SEND_COMMITMENT },
      }),
    );
    if (!output) throw new Error("The wallet returned no signature.");
    return getBase58Decoder().decode(output.signature);
  }
  throw new Error(`${wallet.name} cannot sign a swap on Solana mainnet.`);
}
