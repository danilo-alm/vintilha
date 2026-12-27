import { describe, expect, it } from "vitest";
import {
  syncCollectionOf,
  syncTables,
} from "@/adapters/postgres/sync-collections";
import {
  isSyncCollection,
  syncCollections,
} from "@/modules/sync/contracts/collections";

describe("sync collection map", () => {
  it("gives every logical collection exactly one physical table", () => {
    const mapped = Object.values(syncTables).filter(
      (name): name is NonNullable<typeof name> => name !== null,
    );
    expect([...mapped].sort()).toEqual(Object.keys(syncCollections).sort());
    expect(new Set(mapped).size).toBe(mapped.length);
  });

  it("keeps idempotency records, API tokens and Open Finance out of the log", () => {
    for (const table of [
      "ledger_requests",
      "account_requests",
      "api_tokens",
      "open_finance_connections",
      "open_finance_keys",
    ])
      expect(syncCollectionOf(table)).toBeNull();
  });

  it("refuses a table that was never declared", () => {
    expect(() => syncCollectionOf("unmapped_items")).toThrow(
      "sync collection map",
    );
    expect(() => syncCollectionOf("toString")).toThrow("sync collection map");
  });

  it("uses module-qualified logical names, never physical table names", () => {
    for (const name of Object.keys(syncCollections)) {
      expect(name).toMatch(/^[a-z][A-Za-z]*\.[a-z][A-Za-z]*$/);
      expect(Object.keys(syncTables)).not.toContain(name);
    }
    expect(isSyncCollection("ledger.entries")).toBe(true);
    expect(isSyncCollection("ledger_entries")).toBe(false);
    expect(isSyncCollection("constructor")).toBe(false);
  });
});
