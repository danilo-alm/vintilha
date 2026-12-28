import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

describe("Docker build context", () => {
  // `.claude/worktrees` holds whole copies of the repository, with their dependencies.
  // Without "**/", a pattern ignores only what is at the root.
  it.each([
    ".claude",
    ".agents",
    ".codex",
    ".secrets",
    "mobile",
    "**/node_modules",
    "**/.env",
    "**/.env.*",
    "**/*.pem",
    "**/*.key",
  ])("leaves %s out", async (path) => {
    const ignored = (await readFile(".dockerignore", "utf8")).split("\n");

    expect(ignored).toContain(path);
  });
});
