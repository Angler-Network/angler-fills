import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import type { AppConfig } from "@/lib/config/config";
import type { Rule } from "@/lib/headline/types";
import { lockDocument, lockHash, memoText } from "./document";
import type { RuleLock } from "./schema";
import { MemoWriteError, writeMemo } from "./write-memo";

type Locked = Extract<RuleLock, { status: "locked" }>;

type LockStore = {
  /** Locks by hash, for the life of the server: a rule locked once stays locked, and its older memo still proves it. */
  locks: Map<string, Promise<Locked>>;
  day: string;
  written: number;
};

// On `globalThis`: the start-up warm-up runs in its own bundle and must not lock a rule a second time.
const shared = globalThis as { headlineRuleLocks?: LockStore };

const DEMO = "Demo mode writes nothing on chain. The hash below is what a live run would lock.";
const NO_KEY = "This server has no wallet for rule locks, so the rule is not locked.";
const FAILED = "The Solana RPC did not take the memo, so the rule is not locked.";

const utcDay = (now: Date) => now.toISOString().slice(0, "yyyy-mm-dd".length);

/**
 * Fixes the rule on chain before its result is built: hashes the rule, the window and the code, and writes the hash in a
 * memo. A rule locked before is reused. Never throws: a lock that cannot be written leaves the result unlocked, and says why.
 */
export async function lockRule(rule: Rule, config: AppConfig, now = new Date()): Promise<RuleLock> {
  const document = lockDocument({ rule, windowDays: config.headline.newsDays, commit: config.appCommit ?? null });
  const hash = lockHash(document);
  const notLocked = (reason: string): RuleLock => ({ status: "not_locked", document, hash, reason });
  const { signerKey, memoProgram, confirmSeconds, maxPerDay } = config.ruleLock;
  if (config.demoMode) return notLocked(DEMO);
  if (signerKey === undefined) return notLocked(NO_KEY);

  const store = (shared.headlineRuleLocks ??= {
    locks: new Map<string, Promise<Locked>>(),
    day: utcDay(now),
    written: 0,
  });
  const found = store.locks.get(hash);
  if (found !== undefined) {
    return found.then(
      (lock): RuleLock => ({ ...lock, reused: true }),
      () => notLocked(FAILED),
    );
  }
  if (store.day !== utcDay(now)) Object.assign(store, { day: utcDay(now), written: 0 });
  if (store.written >= maxPerDay) {
    return notLocked(`This server wrote its ${maxPerDay} new locks for today, so this rule is not locked.`);
  }
  store.written += 1;
  const lock = writeMemo(memoText(hash), { ...config, lock: { signerKey, memoProgram, confirmSeconds } }).then(
    (signature): Locked => ({
      status: "locked",
      document,
      hash,
      signature,
      lockedAt: new Date().toISOString(),
      reused: false,
    }),
  );
  store.locks.set(hash, lock);
  try {
    return await lock;
  } catch (error) {
    store.locks.delete(hash);
    console.error("rule lock failed:", describeError(error));
    return notLocked(error instanceof MemoWriteError ? `${error.message} The rule is not locked.` : FAILED);
  }
}
