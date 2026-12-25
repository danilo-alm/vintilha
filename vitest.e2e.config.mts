import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
/** One queue serves everybody, so it is measured before the other files fill it with people. */
const worker = "tests/e2e/worker.test.ts";
/** Reads what everyone does: the only administrator, every account and the whole audit trail. */
const administration = "tests/e2e/administration.test.ts";

/**
 * Groups run one after the other; inside a group, up to `maxWorkers` files run at once. Orders start
 * at 1: Vitest reads 0 with a single worker as "no order" and sends the group to the end.
 */
const group = (
  name: string,
  order: number,
  maxWorkers: number,
  files: { include: string[]; exclude?: string[] },
) => ({
  resolve: { alias },
  test: {
    name,
    ...files,
    maxWorkers,
    sequence: { groupOrder: order },
    // A failure here must be a finding, not something a second attempt hides.
    retry: 0,
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
});

export default defineConfig({
  resolve: { alias },
  test: {
    // One server for every file: each test creates its own people, so files do not see each other.
    globalSetup: ["tests/e2e/support/global-setup.ts"],
    teardownTimeout: 60_000,
    projects: [
      group("worker", 1, 1, { include: [worker] }),
      group("pages", 2, Number(process.env.VINTILHA_E2E_WORKERS ?? 3), {
        include: ["tests/e2e/**/*.test.ts"],
        exclude: [worker, administration],
      }),
      group("administration", 3, 1, { include: [administration] }),
    ],
  },
});
