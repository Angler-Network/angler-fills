const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** The first two characters spell the seed, so seeds up to 3363 never collide. */
function base58Text(length: number, seed: number): string {
  const head = `${BASE58[seed % BASE58.length]}${BASE58[Math.floor(seed / BASE58.length) % BASE58.length]}`;
  const rest = Array.from({ length: length - head.length }, (_, i) => BASE58[(seed * 7 + i * 13) % BASE58.length]);
  return head + rest.join("");
}

/** Valid-looking base58 text for tests. Not real accounts. */
export function sampleAddress(seed: number): string {
  return base58Text(44, seed);
}

export function sampleSignature(seed: number): string {
  return base58Text(88, seed);
}
