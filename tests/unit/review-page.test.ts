import { describe, expect, it } from "vitest";
import { duplicateCopy, type ReviewItem } from "@/modules/review/domain/review";
import type { Entry } from "@/modules/transactions/domain/ledger";
import {
  reviewFullSize,
  reviewPage,
  reviewPreviewSize,
} from "@/modules/review/read-models/review";

const item = (type: ReviewItem["type"], n: number): ReviewItem => ({
  key: `${type}:${n}`,
  type,
  signature: "",
  entries: [],
  detail: {},
});
const many = (type: ReviewItem["type"], count: number) =>
  Array.from({ length: count }, (_, n) => item(type, n));
const sources = (items: ReviewItem[]) => ({
  items,
  accounts: [{ id: "conta-a" }],
  reconciliations: [
    { id: "r-open", accountId: "conta-a", status: "open" },
    { id: "r-closed", accountId: "conta-b", status: "closed" },
  ],
  entries: [{ id: "e1", origin: { type: "import" as const } }],
});

describe("review screen", () => {
  it("orders groups by impact and previews a few items of each", () => {
    const page = reviewPage(
      sources([
        ...many("uncategorized", reviewPreviewSize + 2),
        ...many("balance-difference", 1),
      ]),
    );
    expect(page.type).toBeNull();
    expect(page.total).toBe(reviewPreviewSize + 3);
    expect(page.groups.map((group) => group.kind)).toEqual([
      "balance-difference",
      "uncategorized",
    ]);
    expect(page.groups[1]).toMatchObject({ total: reviewPreviewSize + 2 });
    expect(page.groups[1]!.items).toHaveLength(reviewPreviewSize);
    expect(page.filters).toEqual([
      { kind: "balance-difference", count: 1 },
      { kind: "uncategorized", count: reviewPreviewSize + 2 },
    ]);
    expect(page.openReconciliations).toEqual(new Map([["conta-a", "r-open"]]));
    expect(page.accounts.get("conta-a")).toEqual({ id: "conta-a" });
    // Origins only matter when a duplicate is in the queue.
    expect(page.origins.size).toBe(0);
  });

  it("shows up to the full size of one known type and keeps its empty filter", () => {
    const page = reviewPage(
      sources(many("uncategorized", reviewFullSize + 1)),
      "uncategorized",
    );
    expect(page.type).toBe("uncategorized");
    expect(page.groups[0]!.items).toHaveLength(reviewFullSize);
    const empty = reviewPage(
      sources(many("uncategorized", 1)),
      "transfer-match",
    );
    expect(empty.groups).toEqual([]);
    expect(empty.filters).toEqual([
      { kind: "transfer-match", count: 0 },
      { kind: "uncategorized", count: 1 },
    ]);
  });

  it("ignores an unknown type and maps origins for duplicates", () => {
    const page = reviewPage(
      sources(many("possible-duplicate", 1)),
      "não-existe",
    );
    expect(page.type).toBeNull();
    expect(page.origins).toEqual(new Map([["e1", "import"]]));
  });
});

describe("which duplicate is the copy", () => {
  const entry = (
    id: string,
    type: "manual" | "import",
    recordedAt: string,
    reconciliationId: string | null = null,
  ) =>
    ({
      id,
      reconciliationId,
      origin: { type, recordedAt },
    }) as unknown as Entry;
  it("is the typed one before the one the bank sent", () => {
    expect(
      duplicateCopy([
        entry("a", "import", "2026-11-03"),
        entry("b", "manual", "2026-11-02"),
      ]),
    ).toBe("b");
  });
  it("is the last recorded between equals", () => {
    expect(
      duplicateCopy([
        entry("a", "manual", "2026-11-03"),
        entry("b", "manual", "2026-11-02"),
      ]),
    ).toBe("a");
  });
  it("is never a conferred one", () => {
    expect(
      duplicateCopy([
        entry("a", "manual", "2026-11-03", "r"),
        entry("b", "import", "2026-11-02"),
      ]),
    ).toBe("b");
    expect(duplicateCopy([entry("a", "manual", "2026-11-03", "r")])).toBeNull();
  });
});
