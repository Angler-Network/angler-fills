import { setTimeout as sleep } from "node:timers/promises";

export type RpcGateSettings = {
  /** The least time between the starts of two calls. 0 turns the pacing off. */
  minIntervalMs: number;
  /** The pause of all calls after the first limited call. It doubles with each limited call in a row, with jitter. */
  coolDownBaseMs: number;
  /** The longest pause of all calls: the longest pause one read has between its own tries. */
  coolDownMaxMs: number;
};

/**
 * Paces the calls to one Solana RPC, for every report of the process together. A free RPC limits one address by the
 * calls it makes, and it answers a call over the limit with a `429` or with no answer at all. Calls that start at once
 * and retry on their own clock keep the address over the limit. So the calls start one interval apart, and a limited
 * call makes every call wait, with a pause that doubles until the RPC serves one again.
 */
export class RpcGate {
  private nextStartAt = 0;
  private coolDownUntil = 0;
  private limitedInARow = 0;

  constructor(
    private readonly settings: RpcGateSettings,
    private readonly now: () => number = () => performance.now(),
    private readonly wait: (ms: number) => Promise<unknown> = (ms) => sleep(ms),
    private readonly random: () => number = Math.random,
  ) {}

  /**
   * Resolves when a call may start. Resolves `false`, without a call, when the call could not start within `withinMs`.
   * The gate counts time on the monotonic clock, so a change of the wall clock does not stretch a pause.
   */
  async enter(withinMs: number): Promise<boolean> {
    const deadline = this.now() + withinMs;
    for (;;) {
      const now = this.now();
      const startAt = Math.max(now, this.nextStartAt, this.coolDownUntil);
      if (startAt >= deadline) return false;
      if (startAt === now) {
        this.nextStartAt = now + this.settings.minIntervalMs;
        return true;
      }
      await this.wait(startAt - now);
    }
  }

  /** The RPC served a call: the next limited call starts the pauses again from the shortest one. */
  served(): void {
    this.limitedInARow = 0;
  }

  /** The RPC limited a call, failed it, or did not answer in time. */
  limited(): void {
    const { coolDownBaseMs, coolDownMaxMs } = this.settings;
    const ceiling = Math.min(coolDownBaseMs * 2 ** this.limitedInARow, coolDownMaxMs);
    this.limitedInARow += 1;
    this.coolDownUntil = Math.max(this.coolDownUntil, this.now() + ceiling / 2 + this.random() * (ceiling / 2));
  }
}
