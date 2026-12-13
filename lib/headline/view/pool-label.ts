/** A pool as a reader finds it in the pools table: "JUP / SOL on Meteora", or the name alone when the venue is unknown. */
export function poolLabel(pool: { name: string; dex: string | null }): string {
  return pool.dex === null ? pool.name : `${pool.name} on ${pool.dex}`;
}
