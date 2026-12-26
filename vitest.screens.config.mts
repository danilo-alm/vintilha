import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Pictures of every page for a design review; `npm run capture:screens`. Not a test suite. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    globalSetup: ["tests/e2e/support/global-setup.ts"],
    include: ["tests/screens/*.test.ts"],
    maxWorkers: 4,
    hookTimeout: 180_000,
    teardownTimeout: 60_000,
  },
});
