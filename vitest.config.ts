import { defineConfig } from "vitest/config";
import { resolve } from "./vitest.shared";

// The integration layer has its own config and its own CI job: `pnpm test:integration`.
export default defineConfig({
  resolve,
  test: { environment: "node", include: ["**/*.test.ts"], exclude: ["node_modules", ".next", "tests/integration"] },
});
