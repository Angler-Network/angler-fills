import { fileURLToPath } from "node:url";

export const resolve = {
  alias: {
    "@": fileURLToPath(new URL(".", import.meta.url)),
    // "server-only" throws outside a React Server Component build; tests run server modules directly.
    "server-only": fileURLToPath(new URL("./tests/support/empty-module.ts", import.meta.url)),
  },
};
