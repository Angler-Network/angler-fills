import { getAddressDecoder } from "@solana/kit";

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const ADDRESS_BYTES = 32;
const BYTE_RANGE = 256;

/** A valid Solana address (32 bytes) that differs per seed up to 65535. Not a real account. */
export function sampleAddress(seed: number): string {
  const bytes = new Uint8Array(ADDRESS_BYTES).fill(7);
  bytes[0] = seed % BYTE_RANGE;
  bytes[1] = Math.floor(seed / BYTE_RANGE) % BYTE_RANGE;
  return getAddressDecoder().decode(bytes);
}

/** The first two characters spell the seed, so seeds up to 3363 never collide. */
export function sampleSignature(seed: number): string {
  const head = `${BASE58[seed % BASE58.length]}${BASE58[Math.floor(seed / BASE58.length) % BASE58.length]}`;
  const rest = Array.from({ length: 86 }, (_, i) => BASE58[(seed * 7 + i * 13) % BASE58.length]);
  return head + rest.join("");
}
