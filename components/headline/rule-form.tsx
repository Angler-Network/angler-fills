"use client";

import { Button } from "@/components/ui/button";
import { readRuleForm, type RuleFormValues } from "@/lib/headline/view/rule-form";
import { TokenPicker, type TokenOption } from "./token-picker";

type RuleFormProps = {
  values: RuleFormValues;
  onChange: (name: keyof RuleFormValues, value: string) => void;
  /** Tokens the demo has data for. */
  tokens: readonly TokenOption[];
  demoMode: boolean;
  quoteAssets: readonly string[];
  busy: boolean;
  /** When the last run started, as text. Null before the first run the user starts. */
  lastRun: string | null;
  onRun: () => void;
};

const INPUT =
  "h-10 w-full rounded-inset border border-app-field-border bg-app-field px-3 text-body text-app-ink outline-hidden placeholder:text-app-faint";

type FieldProps = {
  name: keyof RuleFormValues;
  label: string;
  hint: string;
  value: string;
  onChange: (name: keyof RuleFormValues, value: string) => void;
  inputMode?: "decimal" | "numeric";
};

function Field({ name, label, hint, value, onChange, inputMode }: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`rule-${name}`} className="text-label text-app-muted">
        {label}
      </label>
      <input
        id={`rule-${name}`}
        name={name}
        value={value}
        inputMode={inputMode}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(name, event.target.value)}
        className={INPUT}
      />
      <span className="text-label text-app-faint">{hint}</span>
    </div>
  );
}

/** The rule of a Headline Order. The page checks it with the route's schema before it asks for a backtest. */
export function RuleForm({ values, onChange, tokens, demoMode, quoteAssets, busy, lastRun, onRun }: RuleFormProps) {
  const checked = readRuleForm(values);

  return (
    <form
      aria-labelledby="rule-title"
      className="flex flex-col gap-3 rounded-card bg-app-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (checked.rule !== null) onRun();
      }}
    >
      <h2 id="rule-title" className="text-title">
        Headline Order rule
      </h2>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        <Field
          name="token"
          label="Token (mint address)"
          hint={
            demoMode
              ? "Pick a recorded token below. The demo has no news or candles for another token: use live mode for that."
              : "Search a token below, or paste its mint address"
          }
          value={values.token}
          onChange={onChange}
        />
        <Field
          name="minImportance"
          label="Minimum importance"
          hint="News at or above this score, 0 to 100"
          value={values.minImportance}
          onChange={onChange}
          inputMode="numeric"
        />
        <Field
          name="sizeUsd"
          label="Size (USD)"
          hint="Of each trade, entry and exit"
          value={values.sizeUsd}
          onChange={onChange}
          inputMode="decimal"
        />
        <Field
          name="holdingMinutes"
          label="Holding time (minutes)"
          hint="From the entry candle to the exit"
          value={values.holdingMinutes}
          onChange={onChange}
          inputMode="numeric"
        />
        <Field
          name="maxCostBps"
          label="Maximum cost (bps)"
          hint="A trade estimated above this is blocked"
          value={values.maxCostBps}
          onChange={onChange}
          inputMode="decimal"
        />
      </div>
      <TokenPicker
        recorded={tokens}
        quoteAssets={quoteAssets}
        canSearch={!demoMode}
        onPick={(address) => onChange("token", address)}
      />
      {checked.issues.length > 0 && (
        <ul role="alert" className="text-label text-app-down">
          {checked.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || checked.rule === null}>
          {busy ? "Running…" : "Run backtest"}
        </Button>
        {lastRun !== null && <span className="text-label text-app-muted">Last run {lastRun}</span>}
      </div>
    </form>
  );
}
