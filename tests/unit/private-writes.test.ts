import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalQuery } from "@/lib/canonical-query";

describe("canonical query strings", () => {
  it("orders every parameter, including repeated account ids, and drops empty values", () => {
    expect(canonicalQuery("status=posted&accountIds=b&accountIds=a")).toBe(
      "accountIds=a&accountIds=b&status=posted",
    );
    expect(
      canonicalQuery("q=mercado&kind=&status=&from=&to=&accountIds=a"),
    ).toBe("accountIds=a&q=mercado");
    expect(canonicalQuery("month=&accountIds=a", true)).toBe(
      "accountIds=a&month=",
    );
  });
});

describe("private writes", () => {
  it("answer through privateHttp, so every confirmed write carries its synced changes", () => {
    // Session, platform administration and the MCP endpoint change no synced financial entity.
    const outside = /^\/api\/(auth|admin|access|mcp)(\/|$)/u;
    const root = join(process.cwd(), "src/app/api");
    const routes = (readdirSync(root, { recursive: true }) as string[]).filter(
      (file) => file.endsWith("route.ts"),
    );
    const missing: string[] = [];
    for (const file of routes) {
      const source = readFileSync(join(root, file), "utf8");
      const route = `/api/${file.replace(/\\/gu, "/").replace(/\/?route\.ts$/u, "")}`;
      if (outside.test(route)) continue;
      for (const method of ["POST", "PATCH", "PUT", "DELETE"])
        if (
          new RegExp(`export (async function|const) ${method}\\b`, "u").test(
            source,
          ) &&
          !source.includes("privateHttp(")
        )
          missing.push(`${method} ${route}`);
    }
    expect(routes.length).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });
});
