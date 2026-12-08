import { existsSync, readFileSync, rmSync } from "node:fs";
import { BLOCKED_HOSTS_FILE } from "./servers";

/** The e2e layer makes no live call: a server-side call the preload blocked is a failed run, whichever test made it. */
export default function assertNoBlockedCalls(): void {
  if (!existsSync(BLOCKED_HOSTS_FILE)) return;
  const hosts = [...new Set(readFileSync(BLOCKED_HOSTS_FILE, "utf8").split("\n").filter(Boolean))];
  rmSync(BLOCKED_HOSTS_FILE);
  if (hosts.length > 0) throw new Error(`The server tried to call outside this machine: ${hosts.join(", ")}.`);
}
