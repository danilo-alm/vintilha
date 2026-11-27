import { describe, expect, it } from "vitest";
import { canonicalQuery } from "@/lib/canonical-query";

describe("canonical query", () => {
  it("gives the same string whatever the order of names and repeated values", () => {
    const expected = "account=a&account=b&month=2026-11";
    for (const query of [
      "month=2026-11&account=b&account=a",
      "account=a&month=2026-11&account=b",
      "account=b&account=a&month=2026-11",
      "month=2026-11&account=a&account=b",
    ])
      expect(canonicalQuery(query)).toBe(expected);
    expect(canonicalQuery("tag=x&tag=x")).toBe("tag=x&tag=x");
  });

  it("drops empty values unless asked to keep them", () => {
    expect(canonicalQuery("q=&month=2026-11")).toBe("month=2026-11");
    expect(canonicalQuery("q=&month=2026-11", true)).toBe("month=2026-11&q=");
  });
});
