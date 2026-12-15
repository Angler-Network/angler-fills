import { tokenLabel } from "../view/summary/token-label";
import { shortAddress } from "@/lib/solana/tokens";
import type { TxReport, TxSwapOutcome } from "./tx-report-schema";

type StateText = { title: string; text: string };

type Pricing = TxSwapOutcome["pricing"];

/** Why a swap has no cost on the page, in words; null when it has one. */
export function unpricedText(pricing: Pricing, symbols: TxReport["tokenSymbols"]): StateText | null {
  switch (pricing.status) {
    case "priced":
    case "unreliable_market_price":
      return null;
    case "no_trade":
      return {
        title: "No independent market comparison for this swap",
        text: "CoinGecko lists no trade of this transaction, so there is no pool candle to price it against. The amounts above come from the transaction itself; a swap made in this app is still compared with the $1 quotes its swap card read.",
      };
    case "no_block_time":
      return {
        title: "The transaction has no block time",
        text: "The Solana RPC gave no time for its block, so there is no minute to read a market price at.",
      };
    case "unit_not_settled":
      return {
        title: "The unit of a token cannot be settled here",
        text: `${pricing.mints.map((mint) => tokenLabel(mint, symbols)).join(", ")} is a Token-2022 token whose wallet amount is the raw amount times a multiplier (or its mint could not be read). One transaction cannot tell which unit CoinGecko's prices are in; the wallet report of the signer settles it.`,
      };
    case "no_market_price":
      return {
        title: "No market price at that minute",
        text: `CoinGecko has no minute candle within the gap limit for: ${pricing.missing.map((side) => (side === "sol" ? "SOL (the network fee)" : side === "sold_token" ? "the token paid" : "the token received")).join(", ")}.`,
      };
    case "invalid_amount":
      return { title: "An amount is not usable", text: "A side of the swap is zero or not a number." };
    case "multiplier_not_read":
      return { title: "A token's multiplier was not read", text: "Try again in a moment." };
    case "budget_exhausted":
      return { title: "The CoinGecko call budget ran out", text: "Try again in a moment." };
  }
}

/** One line per token a signer gained or paid, for a transaction that is not a swap. */
export function changeLines(changes: Extract<TxReport["outcome"], { kind: "not_swap" }>["changes"]): string[] {
  return changes.map(
    ({ owner, address, amount }) =>
      `${shortAddress(owner)}: ${amount.startsWith("-") ? "" : "+"}${amount} ${shortAddress(address)}`,
  );
}
