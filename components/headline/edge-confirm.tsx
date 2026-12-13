type EdgeConfirmProps = {
  /** Priced headlines of the backtest. */
  n: number;
  /** Headlines the edge check needs. */
  minSample: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** The user's consent to arm a rule whose edge the guard cannot check: the guard then checks the cost only. */
export function EdgeConfirm({ n, minSample, checked, onChange }: EdgeConfirmProps) {
  return (
    <label className="flex items-start gap-2 text-control text-app-ink">
      <input
        type="checkbox"
        className="accent-focus mt-1 size-4 shrink-0 accent-app-accent"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        Arm with the cost check only: the edge is not checked (n = {n}, needs {minSample}).
      </span>
    </label>
  );
}
