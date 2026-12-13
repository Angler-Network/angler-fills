import { compactPriceParts, compactPriceText } from "@/lib/format";

/**
 * A price for a glance, as Angler Trade prints it: four significant digits, and a run of zeros after the point as a
 * small count ($0.0₅1903). A screen reader hears the whole number.
 */
export function CompactPrice({ value }: { value: string }) {
  const { lead, zeros, digits } = compactPriceParts(value);
  if (zeros === null) return <span className="tabular-nums">{lead}</span>;
  return (
    <span className="tabular-nums" title={compactPriceText(value)}>
      <span aria-hidden>
        {lead}
        <sub className="text-[0.7em]">{zeros}</sub>
        {digits}
      </span>
      <span className="sr-only">{compactPriceText(value)}</span>
    </span>
  );
}
