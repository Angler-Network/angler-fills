import { formatRate } from "@/lib/format";
import type { FieldIssues, RuleFormValues } from "@/lib/headline/view/rule-form";
import { TokenChip } from "./token-chip";

type ChangeHandler = (name: keyof RuleFormValues, value: string) => void;

type RuleSentenceProps = {
  values: RuleFormValues;
  issues: FieldIssues;
  /** The symbol of the token on screen, or its short mint. */
  symbol: string;
  onChange: ChangeHandler;
};

const INPUT =
  "h-9 rounded-inset border border-app-field-border bg-app-field px-2 text-center text-control tabular-nums text-app-ink accent-focus placeholder:text-app-faint";

type InlineProps = {
  name: Exclude<keyof RuleFormValues, "token" | "side">;
  label: string;
  value: string;
  issue: string | undefined;
  onChange: ChangeHandler;
  widthClass: string;
  inputMode?: "decimal" | "numeric";
  placeholder?: string;
};

function Inline({ name, label, value, issue, onChange, widthClass, inputMode, placeholder }: InlineProps) {
  return (
    <span className="inline-flex flex-col">
      <input
        name={name}
        aria-label={label}
        aria-invalid={issue !== undefined}
        aria-describedby={issue === undefined ? undefined : `rule-${name}-issue`}
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(name, event.target.value)}
        className={`${INPUT} ${widthClass} ${issue === undefined ? "" : "border-app-down"}`}
      />
      {issue !== undefined && (
        <span id={`rule-${name}-issue`} className="max-w-44 text-caption text-app-danger">
          {issue}
        </span>
      )}
    </span>
  );
}

function Sides({ value, onChange }: { value: string; onChange: ChangeHandler }) {
  return (
    <span role="radiogroup" aria-label="Side" className="inline-flex overflow-hidden rounded-control bg-app-chip">
      {(["buy", "sell"] as const).map((side) => (
        <button
          key={side}
          type="button"
          role="radio"
          aria-checked={value === side}
          onClick={() => onChange("side", side)}
          className={`h-9 px-3 text-control font-semibold capitalize ${value === side ? "bg-app-selected text-app-ink shadow-[inset_0_-2px_0_rgb(var(--app-brand))]" : "text-app-muted hover:text-app-ink"}`}
        >
          {side}
        </button>
      ))}
    </span>
  );
}

function costEcho(maxCostBps: string): string {
  try {
    return formatRate(maxCostBps).split(" ")[0] ?? "";
  } catch {
    return "";
  }
}

/** The rule as a sentence with its values inline: "When JUP news scores 30 or more, buy $1000, hold 60 min, skip if the cost is above 50 bps." */
export function RuleSentence({ values, issues, symbol, onChange }: RuleSentenceProps) {
  const field = { onChange } as const;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-2 text-control text-app-ink">
      <span>When</span>
      <TokenChip symbol={symbol} mint={values.token} />
      <span>news scores</span>
      <Inline
        {...field}
        name="minImportance"
        label="Minimum importance"
        value={values.minImportance}
        issue={issues.minImportance}
        widthClass="w-16"
        inputMode="numeric"
      />
      <span>or more</span>
      <span>and its headline contains</span>
      <Inline
        {...field}
        name="keyword"
        label="Headline contains (optional)"
        value={values.keyword}
        issue={issues.keyword}
        widthClass="w-32"
        placeholder="any word"
      />
      <span>,</span>
      <Sides value={values.side} onChange={onChange} />
      <span>$</span>
      <Inline
        {...field}
        name="sizeUsd"
        label="Size (USD)"
        value={values.sizeUsd}
        issue={issues.sizeUsd}
        widthClass="w-24"
        inputMode="decimal"
      />
      <span>of it, hold</span>
      <Inline
        {...field}
        name="holdingMinutes"
        label="Holding time (minutes)"
        value={values.holdingMinutes}
        issue={issues.holdingMinutes}
        widthClass="w-16"
        inputMode="numeric"
      />
      <span>min, and skip if the cost is above</span>
      <Inline
        {...field}
        name="maxCostBps"
        label="Maximum cost (bps)"
        value={values.maxCostBps}
        issue={issues.maxCostBps}
        widthClass="w-20"
        inputMode="decimal"
      />
      <span>bps{costEcho(values.maxCostBps) === "" ? "" : ` (${costEcho(values.maxCostBps)})`}.</span>
    </p>
  );
}
