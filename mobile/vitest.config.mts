import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Only what does not need React Native: the drawing is checked on the simulator. */
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: at("../src/") },
      { find: /^~\//, replacement: at("./src/") },
      { find: "next-intl", replacement: "use-intl" },
    ],
  },
  test: { include: ["tests/**/*.test.ts"] },
});
