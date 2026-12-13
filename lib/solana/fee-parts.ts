/** The base fee of a transaction is this per signature, set by the protocol (not by the sender or the market). */
export const LAMPORTS_PER_SIGNATURE = 5000n;

/**
 * The network fee of a transaction (`meta.fee`) as its base fee and its priority fee. The base is
 * `LAMPORTS_PER_SIGNATURE` per signature; the priority fee is the rest, never below 0. Null when the signature count is
 * unknown or not a count a transaction can have (it has at least one): the split is not guessed.
 */
export function feeParts(
  feeLamports: bigint,
  signatureCount: number | null,
): { baseLamports: bigint; priorityLamports: bigint } | null {
  if (signatureCount === null || !Number.isSafeInteger(signatureCount) || signatureCount < 1) return null;
  const baseLamports = BigInt(signatureCount) * LAMPORTS_PER_SIGNATURE;
  const priorityLamports = feeLamports > baseLamports ? feeLamports - baseLamports : 0n;
  return { baseLamports, priorityLamports };
}
