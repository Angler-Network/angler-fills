import { readManifest } from "@/lib/coingecko/recording/manifest";

/** Tokens and the pool the committed fixtures were recorded for. */
export const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
export const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const SOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUP_POOL = "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg";
/** The pool the backtest runs JUP on: the listed one with the most trades in 24 hours, not the deepest one the spot screen opens with. */
export const JUP_BACKTEST_POOL = "C1MgLojNLWBKADvu9BHdtgzz1oZX4dZ5zGdGcgvvW8Wz";

/** The moment the headline backtest was recorded for (`manifest.headline`): demo mode reads the backtest as of this time. */
export async function headlineRecordedAt(mint = JUP): Promise<Date> {
  const entry = (await readManifest()).headline.find((recorded) => recorded.mint === mint);
  if (entry === undefined) throw new Error(`the fixtures hold no headline backtest recording of ${mint}`);
  return new Date(entry.recordedAt);
}

/** The moment the fixtures were recorded: demo mode reads as of this time, and a live test sets the clock to it. */
export async function recordedAt(): Promise<Date> {
  return new Date((await readManifest()).recordedAt);
}
