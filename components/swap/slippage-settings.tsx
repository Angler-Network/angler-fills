"use client";

import { useState } from "react";
import { SLIPPAGE_PRESETS_BPS, bpsToPercent, percentToBps, slippageWarning } from "@/lib/swap/slippage";

type SlippageSettingsProps = {
  /** Null is Auto: Jupiter's default tolerance. */
  value: number | null;
  onChange: (bps: number | null) => void;
};

function chipClass(active: boolean): string {
  return `h-7 shrink-0 rounded-control px-2 text-label font-semibold ${
    active ? "bg-app-brand text-app-on-brand" : "bg-app-chip text-app-muted hover:text-app-ink"
  }`;
}

export function SlippageSettings({ value, onChange }: SlippageSettingsProps) {
  const [custom, setCustom] = useState("");
  const warning = slippageWarning(value);

  return (
    <div className="flex flex-col gap-2 rounded-inset border border-app-hairline bg-app-chip/30 p-2.5">
      <div className="flex items-center justify-between text-label">
        <span className="font-semibold text-app-ink">Max slippage</span>
        <span className="text-app-faint">
          {value === null ? "Auto: Jupiter default" : `Fixed ${bpsToPercent(value)}`}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setCustom("");
            onChange(null);
          }}
          className={chipClass(value === null)}
        >
          Auto
        </button>
        {SLIPPAGE_PRESETS_BPS.map((bps) => (
          <button
            key={bps}
            type="button"
            onClick={() => {
              setCustom("");
              onChange(bps);
            }}
            className={chipClass(value === bps && custom === "")}
          >
            {bpsToPercent(bps)}
          </button>
        ))}
        <label
          className={`flex h-7 min-w-0 flex-1 items-center gap-1 rounded-control border px-2 text-label ${
            custom ? "border-app-brand" : "border-app-hairline-strong"
          }`}
        >
          <input
            aria-label="Custom max slippage in percent"
            inputMode="decimal"
            placeholder="Custom"
            value={custom}
            onChange={(event) => {
              const text = event.target.value.replace(/[^0-9.]/g, "");
              setCustom(text);
              const bps = percentToBps(text);
              if (bps !== null) onChange(bps);
            }}
            className="w-full min-w-0 bg-transparent text-right tabular-nums text-app-ink outline-hidden placeholder:text-app-faint"
          />
          <span className="text-app-muted">%</span>
        </label>
      </div>
      {warning && <p className="text-label text-app-danger">{warning}</p>}
    </div>
  );
}
