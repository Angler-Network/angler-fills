import { defineConfig } from "vitest/config";
import { resolve } from "./vitest.shared";

// The integration layer has its own config and its own CI job: `pnpm test:integration`.
export default defineConfig({
  resolve,
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next", "coverage", "tests/integration"],
    // Information only: `pnpm test:coverage` reports, it never fails on a threshold.
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "hooks/**/*.ts", "proxy.ts"],
      exclude: ["**/*.test.ts", "lib/test/**"],
      reporter: ["text-summary", "json-summary", "html"],
    },
  },
});
