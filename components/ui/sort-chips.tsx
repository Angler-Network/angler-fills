import { chipClass } from "./segmented";

type SortChipsProps<T extends string> = {
  /** The id of the "Sort by" label, unique on the page. */
  labelId: string;
  orders: readonly { order: T; label: string }[];
  order: T;
  onChange: (order: T) => void;
};

/** "Sort by" and one pressed chip per order of a table. */
export function SortChips<T extends string>({ labelId, orders, order, onChange }: SortChipsProps<T>) {
  return (
    <div className="flex items-center gap-1.5 text-caption text-app-muted">
      <span id={labelId}>Sort by</span>
      <div role="group" aria-labelledby={labelId} className="flex gap-1">
        {orders.map((item) => (
          <button
            key={item.order}
            type="button"
            aria-pressed={order === item.order}
            onClick={() => onChange(item.order)}
            className={chipClass(order === item.order)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
