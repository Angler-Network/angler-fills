import path from "node:path";

export const DEMO_PORT = 3100;
export const SIGNING_PORT = 3101;
export const DEMO_URL = `http://127.0.0.1:${DEMO_PORT}`;
/** The server with a fake Coingecko key, so the swap card is not in demo mode. */
export const SIGNING_URL = `http://127.0.0.1:${SIGNING_PORT}`;

export const OFFLINE_PRELOAD = path.join(process.cwd(), "e2e/support/offline-upstreams.ts");
/** Each blocked server-side call adds its host here; the global teardown fails the run when there is one. */
export const BLOCKED_HOSTS_FILE = path.join(process.cwd(), "e2e-blocked-hosts.log");
