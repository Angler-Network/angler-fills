"use client";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import type { NewsProfileRead } from "@/hooks/headline/use-news-profile";
import type { RecordedToken } from "@/lib/coingecko/recording/manifest";
import { readRuleForm, type RuleFormValues, tokenHint } from "@/lib/headline/view/rule/rule-form";
import { shortAddress } from "@/lib/solana/tokens";
import { CopyLinkButton } from "./copy-link-button";
import { ImportanceHistogram } from "./importance-histogram";
import { RuleSentence } from "./rule-sentence";
import { TokenChips } from "./token-chips";
import { TokenPicker } from "./token-picker";

type RuleFormProps = {
  values: RuleFormValues;
  onChange: (name: keyof RuleFormValues, value: string) => void;
  /** Tokens the demo has data for. */
  tokens: readonly RecordedToken[];
  /** What Angler has on the token in the window, and the tokens that have news. */
  profile: NewsProfileRead;
  demoMode: boolean;
  quoteAssets: readonly string[];
  busy: boolean;
  /** When the last run started, as text. Null before the first run the user starts. */
  lastRun: string | null;
  onRun: () => void;
  /** The page's link to the rule that was run. Null before a rule ran. */
  shareUrl: string | null;
};

function symbolOf({ state, candidates }: NewsProfileRead, tokens: readonly RecordedToken[], mint: string): string {
  if (state.status === "ready" && state.data.token.address === mint) return state.data.token.symbol;
  const known = [...(candidates ?? []), ...tokens].find((token) => token.address === mint);
  return known?.symbol ?? shortAddress(mint);
}

/** Why a token has no news to trade on, in words, when the profile says it has none. */
function noNews(profile: NewsProfileRead, symbol: string): string | null {
  if (profile.state.status !== "ready" || profile.state.data.total > 0) return null;
  const { unavailable, floor } = profile.state.data;
  if (unavailable !== null) return unavailable;
  const importance = floor > 0 ? ` at importance ${floor} or more` : "";
  return `Angler has no headline linked to ${symbol}${importance} in this window.`;
}

/** The rule of a Headline Order, written as a sentence. The page checks it with the route's schema before it asks for a backtest. */
export function RuleForm({
  values,
  onChange,
  tokens,
  profile,
  demoMode,
  quoteAssets,
  busy,
  lastRun,
  onRun,
  shareUrl,
}: RuleFormProps) {
  const checked = readRuleForm(values);
  const symbol = symbolOf(profile, tokens, values.token);
  const empty = noNews(profile, symbol);

  return (
    <form
      aria-labelledby="rule-title"
      className="flex flex-col gap-3 rounded-card border border-app-hairline bg-app-card shadow-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (checked.rule !== null) onRun();
      }}
    >
      <h2 id="rule-title" className="text-setting-title">
        Headline order rule
      </h2>
      <RuleSentence values={values} issues={checked.issues} symbol={symbol} onChange={onChange} />
      <ImportanceHistogram
        profile={profile.state}
        value={values.minImportance}
        onChange={(value) => onChange("minImportance", value)}
      />
      {empty !== null && <Notice size="caption">{empty}</Notice>}
      <TokenChips
        candidates={profile.candidates}
        recorded={tokens}
        selected={values.token}
        onPick={(address) => onChange("token", address)}
      />
      {profile.state.status === "ready" && (
        <div>
          <SourceChip
            subject="Headline counts"
            provider={PROVIDERS.angler}
            provenance={profile.state.data.provenance}
            detail="the histogram and the counts on the token chips"
          />
        </div>
      )}
      <TokenPicker quoteAssets={quoteAssets} canSearch={!demoMode} onPick={(address) => onChange("token", address)} />
      <details className="text-caption text-app-muted">
        <summary className="cursor-pointer">Paste a mint address</summary>
        <div className="mt-2 flex flex-col gap-1">
          <label htmlFor="rule-token">Token (mint address)</label>
          <input
            id="rule-token"
            name="token"
            value={values.token}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onChange("token", event.target.value)}
            className="h-10 w-full rounded-inset border border-app-field-border bg-app-field px-3 font-mono text-control text-app-ink accent-focus"
          />
          {checked.issues.token !== undefined && <span className="text-app-danger">{checked.issues.token}</span>}
          <span>{tokenHint(demoMode, tokens.length)}</span>
        </div>
      </details>
      <p className="text-caption text-app-faint">
        News is matched on the token&apos;s coin. There is no sentiment filter: the news API key of this app does not
        provide sentiment.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || checked.rule === null}>
          {busy ? "Running…" : "Run backtest"}
        </Button>
        <CopyLinkButton path={shareUrl} />
        {lastRun !== null && <span className="text-caption text-app-muted">Last run {lastRun}</span>}
      </div>
    </form>
  );
}
