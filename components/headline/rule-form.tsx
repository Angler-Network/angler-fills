"use client";

import { useState } from "react";
import { readRuleForm, type RuleFormValues } from "@/lib/headline/view/rule-form";
import type { Rule } from "@/lib/headline/types";

export type TokenOption = { address: string; symbol: string };

type RuleFormProps = {
  initial: RuleFormValues;
  /** Tokens the demo has data for. Any other mint can be typed. */
  tokens: readonly TokenOption[];
  busy: boolean;
  onRun: (rule: Rule) => void;
};

const INPUT =
  "h-10 w-full rounded-inset border border-app-field-border bg-app-field px-3 text-body text-app-ink outline-hidden placeholder:text-app-faint";

type FieldProps = {
  name: keyof RuleFormValues;
  label: string;
  hint: string;
  value: string;
  onChange: (name: keyof RuleFormValues, value: string) => void;
  list?: string;
  inputMode?: "decimal" | "numeric";
};

function Field({ name, label, hint, value, onChange, list, inputMode }: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`rule-${name}`} className="text-label text-app-muted">
        {label}
      </label>
      <input
        id={`rule-${name}`}
        name={name}
        value={value}
        list={list}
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
export function RuleForm({ initial, tokens, busy, onRun }: RuleFormProps) {
  const [values, setValues] = useState(initial);
  const checked = readRuleForm(values);

  function change(name: keyof RuleFormValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  return (
    <form
      aria-labelledby="rule-title"
      className="flex flex-col gap-3 rounded-card bg-app-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (checked.rule !== null) onRun(checked.rule);
      }}
    >
      <h2 id="rule-title" className="text-title">
        Headline Order rule
      </h2>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        <Field
          name="token"
          label="Token (mint address)"
          hint="One of the recorded tokens, or any Solana mint"
          value={values.token}
          onChange={change}
          list="rule-tokens"
        />
        <Field
          name="minImportance"
          label="Minimum importance"
          hint="News at or above this score, 0 to 100"
          value={values.minImportance}
          onChange={change}
          inputMode="numeric"
        />
        <Field
          name="sizeUsd"
          label="Size (USD)"
          hint="Of each trade, entry and exit"
          value={values.sizeUsd}
          onChange={change}
          inputMode="decimal"
        />
        <Field
          name="holdingMinutes"
          label="Holding time (minutes)"
          hint="From the entry candle to the exit"
          value={values.holdingMinutes}
          onChange={change}
          inputMode="numeric"
        />
        <Field
          name="maxCostBps"
          label="Maximum cost (bps)"
          hint="A trade estimated above this is blocked"
          value={values.maxCostBps}
          onChange={change}
          inputMode="decimal"
        />
      </div>
      <datalist id="rule-tokens">
        {tokens.map((token) => (
          <option key={token.address} value={token.address}>
            {token.symbol}
          </option>
        ))}
      </datalist>
      {checked.issues.length > 0 && (
        <ul role="alert" className="text-label text-app-down">
          {checked.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      <div>
        <button
          type="submit"
          disabled={busy || checked.rule === null}
          className="h-10 rounded-cta bg-app-brand px-4 text-title text-app-on-brand disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Running…" : "Run backtest"}
        </button>
      </div>
    </form>
  );
}
