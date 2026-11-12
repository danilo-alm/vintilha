import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const config = readFileSync(join(root, "eslint.config.mjs"), "utf8");
const pending = [
  ...config
    .slice(
      config.indexOf("const pendingMoneyArithmetic = ["),
      config.indexOf("];", config.indexOf("const pendingMoneyArithmetic = [")),
    )
    .matchAll(/"([^"]+)"/gu),
].map((match) => match[1]!);
const money =
  /from\s+"decimal\.js"|import\s*\{[^}]*\b(Money|qty)\b[^}]*\}\s*from\s+"[^"]*domain\/(ledger|portfolio)"/u;

describe("single source of financial rules (lint pending list)", () => {
  it("lists only files that exist and still compute money", () => {
    const stale = pending.filter(
      (file) =>
        !existsSync(join(root, file)) ||
        !money.test(readFileSync(join(root, file), "utf8")),
    );
    expect(stale).toEqual([]);
  });

  it("keeps the pending list sorted, so additions stand out in review", () => {
    expect(pending).toEqual([...pending].sort());
  });
});
