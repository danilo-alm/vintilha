import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts", "tests/api/**/*.test.ts"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "components",
          include: ["tests/components/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["tests/components/setup.tsx"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // Declarations and generated types only: nothing here can be exercised.
      exclude: ["src/**/*.d.ts"],
      reporter: ["text-summary", "json-summary", "html"],
      reportsDirectory: "coverage",
      // A ratchet, not a goal: set just below what was measured on 04/11/2026. Raise it as tests
      // are added; lowering it needs a reason. See docs/estrategia-de-testes.md.
      thresholds: {
        lines: 46,
        statements: 46,
        functions: 45,
        branches: 34,
        "src/modules/*/domain/**": { lines: 92, branches: 82 },
        "src/modules/*/application/**": { lines: 80, branches: 66 },
        "src/entrypoints/**": { lines: 90, branches: 85 },
        "src/app/api/**": { lines: 92, branches: 50 },
        "src/lib/**": { lines: 95, branches: 90 },
      },
    },
  },
});
