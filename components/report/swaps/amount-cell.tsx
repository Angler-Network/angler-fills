import { shortAddress } from "@/lib/solana/tokens";
import { formatAmount } from "@/lib/report/view/swaps/display";
import type { RowSwap } from "@/lib/report/view/swaps/row-types";

type AmountCellProps = {
  side: RowSwap["sold"];
  /** The symbol Coingecko gives the token, when it names it: shown first, with the mint behind it. */
  symbol: string | undefined;
  /** The swap's scaled tokens: the cell of one of them says what unit its amount is in. */
  scaledUi: RowSwap["scaledUi"];
};

type ScaledEntry = NonNullable<RowSwap["scaledUi"]>[number];

const UNIT_NOTE = {
  converted: "wallet units, raw x",
  converted_assumed: "wallet units, assumed raw x",
  already_ui: "wallet units, multiplier",
} as const;

function unitNote(entry: ScaledEntry): string {
  if (entry.unit === "not_read") return "multiplier not read";
  const asRead = entry.basis === "as_read" ? ", as read today, may differ then" : "";
  return `${UNIT_NOTE[entry.unit]} ${entry.multiplier}${asRead}`;
}

export function AmountCell({ side, symbol, scaledUi }: AmountCellProps) {
  const shown = formatAmount(side.amount);
  const entry = scaledUi?.find((item) => item.mint === side.address);
  return (
    <td className="px-3 py-2">
      <div className="tabular-nums">
        {shown}
        {symbol !== undefined && (
          <>
            {" "}
            <span title={side.address}>{symbol}</span>
          </>
        )}
      </div>
      {shown !== side.amount && <div className="break-all font-mono text-caption text-app-faint">{side.amount}</div>}
      {entry && <div className="text-caption text-app-muted">{unitNote(entry)}</div>}
      <div className="font-mono text-caption text-app-muted" title={side.address}>
        {shortAddress(side.address)}
      </div>
    </td>
  );
}
