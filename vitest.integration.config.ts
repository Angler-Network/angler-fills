import { defineConfig } from "vitest/config";
import { resolve } from "./vitest.shared";

export default defineConfig({
  resolve,
  test: {
    environment: "node",
    include: ["tests/integration/**/*.integration.test.ts"],
    setupFiles: ["tests/integration/support/setup.ts"],
  },
});
