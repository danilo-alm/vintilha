import { describe, expect, it, vi } from "vitest";
import {
  isClientId,
  nextEntityId,
  parseEntityIds,
  withClientIds,
} from "@/adapters/postgres/client-ids";

const a = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const b = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";

describe("client entity ids", () => {
  it("hands the client's ids in order, then generates server ids", () => {
    withClientIds([a, b], () => {
      expect(nextEntityId()).toBe(a);
      expect(nextEntityId()).toBe(b);
      const third = nextEntityId();
      expect(third).not.toBe(a);
      expect(isClientId(a)).toBe(true);
      expect(isClientId(third)).toBe(false);
    });
    expect(isClientId(a)).toBe(false);
    expect(nextEntityId()).toMatch(/^[0-9a-f-]{36}$/u);
  });

  it.each([
    [null, []],
    ["", []],
    [`${a}, ${b}`, [a, b]],
  ])("parses %j", (header, ids) => {
    expect(parseEntityIds(header)).toEqual(ids);
  });

  it.each([
    "not-a-uuid",
    `${a},${a}`,
    a.toUpperCase(),
    Array.from(
      { length: 51 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    ).join(","),
  ])("refuses %s", (header) => {
    expect(parseEntityIds(header)).toBeNull();
  });
});

describe("two instances of the module", () => {
  it("share the ids of a request, as routes bundled apart share the services", async () => {
    vi.resetModules();
    const other = await import("@/adapters/postgres/client-ids");
    expect(other.nextEntityId).not.toBe(nextEntityId);
    const id = "3f0c8f3e-7a51-4b6c-9d2e-1a2b3c4d5e6f";
    expect(withClientIds([id], () => other.nextEntityId())).toBe(id);
  });
});
