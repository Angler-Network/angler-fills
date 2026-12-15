"use client";

import { useState } from "react";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { useSwapQuote } from "@/hooks/swap/use-swap-quote";
import { useSwapSubmit } from "@/hooks/swap/use-swap-submit";
import { useApiQuery } from "@/hooks/use-api-query";
import { balanceAnswerSchema, balanceUrl } from "@/lib/swap/balance-api";
import type { CostLevels } from "@/lib/pretrade/cost-level";
import type { ReportScope } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { balanceText, maxAmountText, shortfallText, typedAmountUnits, type Holding } from "@/lib/swap/balance";
import { isQuoteFresh, quoteMatchesForm } from "@/lib/swap/quote-guard";
import { PayField, type BalanceView } from "./pay-field";
import { PreTradePanel } from "./pre-trade-panel";
import { QuoteBlock } from "./quote-block";
import { SlippageSettings } from "./slippage-settings";
import { ReceiveLine } from "./receive-line";
import { SwapResult } from "./swap-result";
import { TradeDirection, type Direction } from "./trade-direction";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type SwapCardProps = {
  /** The token the card is about: bought with SOL or USDC, or sold for one of them. */
  token: SwapToken;
  /** SOL and USDC, from the server's configuration: what the token is bought with or sold for. */
  sellTokens: readonly SwapToken[];
  /** Quotes still load in demo mode; only signing and sending is off. */
  demoMode: boolean;
  /** A loaded quote cannot be signed after this age. */
  quoteMaxAgeSeconds: number;
  /** Addresses of the quote assets (stablecoins, SOL), from the server's configuration. */
  quoteAssets: readonly string[];
  /** Which wallets have an execution report: the card reads the wallet's past cost only where one can exist. */
  reportScope: ReportScope;
  /** The cost levels of the cost strip, from the server's configuration. */
  costLevels: CostLevels;
  /** The size of the reference quote the cost is measured against, in USD, from the server's configuration. */
  quoteReferenceUsd: string;
  /** The mint of SOL and the lamports of it that a sale keeps in the wallet for fees, from the server's configuration. */
  solReserve: { mint: string; lamports: number };
};

export function SwapCard({
  token,
  sellTokens,
  demoMode,
  quoteMaxAgeSeconds,
  quoteAssets,
  reportScope,
  costLevels,
  quoteReferenceUsd,
  solReserve,
}: SwapCardProps) {
  const counters = sellTokens.filter((option) => option.mint !== token.mint);
  const [direction, setDirection] = useState<Direction>("buy");
  const [counterMint, setCounterMint] = useState(counters[0]?.mint);
  const [amountText, setAmountText] = useState("");
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const [balanceReads, setBalanceReads] = useState(0);
  // A scaled token's amount is converted with the multiplier of the time the page opened.
  const [openedAtSeconds] = useState(() => Math.floor(Date.now() / MS_PER_SECOND));
  const { address } = useSolanaWallet();
  const { state: submitState, submit, reset } = useSwapSubmit();

  const counter = counters.find((option) => option.mint === counterMint) ?? counters[0];
  const payToken = direction === "buy" ? counter : token;
  const receiveToken = direction === "buy" ? token : counter;
  const balance = useApiQuery(
    address === null ? null : balanceUrl(address, payToken?.mint ?? ""),
    balanceAnswerSchema,
    balanceReads,
  );
  const amount = payToken ? typedAmountUnits(amountText, payToken, openedAtSeconds) : null;
  const quoteMaxAgeMs = quoteMaxAgeSeconds * MS_PER_SECOND;
  const form = {
    inputMint: payToken?.mint ?? "",
    outputMint: receiveToken?.mint ?? "",
    amount: payToken ? amount : null,
    slippageBps,
  };
  const { state: quoteState, refresh: refreshQuote } = useSwapQuote(form, quoteMaxAgeMs);

  if (!counter || !payToken || !receiveToken) return null;

  const holding: Holding | null =
    balance.status === "ready"
      ? {
          token: payToken,
          units: balance.data.amount,
          isNative: payToken.mint === solReserve.mint,
          reserveLamports: solReserve.lamports,
          seconds: openedAtSeconds,
        }
      : null;
  const shortfall = holding && shortfallText(holding, amount);
  const balanceView: BalanceView =
    address === null
      ? { status: "none" }
      : holding && balance.status === "ready"
        ? {
            status: "ready",
            text: `${balanceText(holding)} ${payToken.symbol}`,
            provenance: balance.data.provenance,
            onMax: () => changeAmount(maxAmountText(holding)),
            maxDisabled: maxAmountText(holding) === "0",
          }
        : balance.status === "error"
          ? { status: "unavailable", message: balance.message }
          : { status: "loading" };

  function changeAmount(text: string) {
    setAmountText(text);
    reset();
  }

  // A quote that no longer matches the form must not be signed: the effect that refetches runs after the render.
  const quote = quoteState.status === "ready" && quoteMatchesForm(quoteState.quote, form) ? quoteState.quote : null;

  const note = demoMode
    ? "Swapping is disabled in demo mode. Quotes are live."
    : !address
      ? "Connect a wallet to swap."
      : null;
  const busy = submitState.status === "signing";
  const expired = quoteState.status === "expired";

  async function handleSwap() {
    if (quoteState.status !== "ready" || !quote) return;
    if (!isQuoteFresh(quoteState.fetchedAt, Date.now(), quoteMaxAgeMs)) {
      refreshQuote();
      return;
    }
    // One quote, one swap: after a send the form is emptied and the loaded quote is dropped, so a second click has nothing to sign.
    if (await submit(quote)) {
      setAmountText("");
      setBalanceReads((count) => count + 1);
      refreshQuote();
    }
  }

  const quoteReadAt = quoteState.status === "ready" ? quoteState.fetchedAt : 0;
  // A quote that failed or aged out says so above the button; a loaded one is a row under Details.
  const quoteNeedsAttention = quoteState.status === "error" || quoteState.status === "expired";
  const quoteBlock = (
    <QuoteBlock
      state={quoteState}
      quote={quote}
      buyToken={receiveToken}
      auto={slippageBps === null}
      maxAgeSeconds={quoteMaxAgeSeconds}
    />
  );
  const slippage = (
    <SlippageSettings
      disabled={busy}
      value={slippageBps}
      onChange={(bps) => {
        setSlippageBps(bps);
        reset();
      }}
    />
  );
  const tokenControl =
    direction === "buy" ? (
      <select
        aria-label="Token to sell"
        disabled={busy}
        value={payToken.mint}
        onChange={(event) => {
          setCounterMint(event.target.value);
          reset();
        }}
        className="h-8 rounded-control bg-app-chip px-2 text-control text-app-ink"
      >
        {counters.map((option) => (
          <option key={option.mint} value={option.mint}>
            {option.symbol}
          </option>
        ))}
      </select>
    ) : (
      <span className="text-control font-semibold text-app-ink">{payToken.symbol}</span>
    );
  return (
    <Card label="Swap" title="Swap" className="w-full">
      <div className="flex flex-col gap-1.5">
        <PayField
          amountText={amountText}
          disabled={busy}
          onAmountChange={changeAmount}
          tokenControl={tokenControl}
          balance={balanceView}
        />
        <TradeDirection
          direction={direction}
          token={token}
          counters={counters}
          counter={counter}
          disabled={busy}
          onFlip={() => {
            setDirection(direction === "buy" ? "sell" : "buy");
            changeAmount("");
          }}
          onCounterChange={(mint) => {
            setCounterMint(mint);
            reset();
          }}
        />
      </div>

      {amountText !== "" && amount === null && (
        <Notice tone="error" size="caption" announce={false}>
          Enter an amount above zero.
        </Notice>
      )}
      {quote !== null && <ReceiveLine quote={quote} buyToken={receiveToken} at={quoteReadAt} />}
      {amount !== null && quoteState.status !== "idle" && quoteNeedsAttention && quoteBlock}
      <PreTradePanel
        quote={quote}
        networkFee={quote !== null && quoteState.status === "ready" ? quoteState.networkFee : null}
        quoteLoading={amount !== null && quoteState.status === "loading"}
        sellToken={payToken}
        buyToken={receiveToken}
        token={token}
        wallet={address}
        quoteAssets={quoteAssets}
        reportScope={reportScope}
        costLevels={costLevels}
        quoteReferenceUsd={quoteReferenceUsd}
        action={{
          busy,
          expired,
          disabled: shortfall !== null || (expired ? busy : demoMode || !address || !quote || busy),
          sticky: quote !== null,
          note,
          blocked: shortfall,
          onClick: () => (expired ? refreshQuote() : void handleSwap()),
        }}
        quoteDetails={
          <>
            {amount !== null && quoteState.status !== "idle" && !quoteNeedsAttention && quoteBlock}
            {slippage}
          </>
        }
      />
      <SwapResult state={submitState} />
    </Card>
  );
}
