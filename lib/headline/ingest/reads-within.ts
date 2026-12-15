import { mapLimit } from "@/lib/shared/async/map-limit";

/**
 * Starts `read` for every item, `limit` at a time, and gives the values that are in after `waitMs`, in the input order.
 * A read still running then goes on (its caller keeps the value for the next ask); a failed read gives nothing.
 */
export async function readsWithin<T, R>(
  items: readonly T[],
  limit: number,
  waitMs: number,
  read: (item: T) => Promise<R>,
): Promise<R[]> {
  const done = new Map<number, R>();
  const all = mapLimit(items, limit, (item, index) =>
    read(item).then(
      (value) => void done.set(index, value),
      () => undefined,
    ),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, waitMs);
  });
  await Promise.race([all, deadline]);
  clearTimeout(timer);
  return items.flatMap((_, index) => (done.has(index) ? [done.get(index) as R] : []));
}
