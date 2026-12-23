import { describe, expect, it } from "vitest";
import { entryDetailPage } from "@/modules/transactions/read-models/entry-detail";
import {
  labelUsage,
  rulesInOrder,
} from "@/modules/transactions/read-models/organization";
import {
  emptyLedgerState,
  type Entry,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";

const accountId = "00000000-0000-4000-8000-000000000001";
const entry = {
  id: "synthetic-entry",
  tenantId: "synthetic-tenant-a",
  version: 4,
  kind: "expense",
  amount: "12.50",
  currency: "BRL",
  accountId,
  destinationAccountId: null,
  date: "2026-11-10",
  destinationDate: null,
  destinationAmount: null,
  destinationCurrency: null,
  description: "Compra de teste sintética",
  payee: "Mercado sintético",
  notes: "Observação sintética",
  categoryId: "synthetic-category",
  tagIds: [],
  status: "posted",
  splits: null,
  cardPayment: null,
  reconciliationId: null,
  ruleId: null,
  mergedFrom: null,
  mergedEnd: null,
  origin: {
    original: {
      description: "Descrição original sintética",
      payee: "Nome original sintético",
      privateReference: "must-not-leave-server",
    },
  },
  history: [{ version: 3, amount: "999.99" }],
  connectionReference: "external-secret-reference",
} as unknown as Entry;
const ledger = (): LedgerState => ({
  ...emptyLedgerState(),
  entries: [entry],
  labels: [
    {
      id: "synthetic-category",
      name: "Categoria sintética",
      type: "category",
      icon: "food",
      parentId: null,
      version: 2,
    } as never,
  ],
  attachments: [
    {
      id: "older-file",
      entryId: "synthetic-entry",
      fileName: "antigo-sintetico.pdf",
      contentType: "application/pdf",
      size: 10,
      recordedAt: "2026-11-01T10:00:00.000Z",
      storageKey: "private-storage-object",
    },
    {
      id: "synthetic-file",
      entryId: "synthetic-entry",
      fileName: "recibo-sintetico.pdf",
      contentType: "application/pdf",
      size: 2048,
      recordedAt: "2026-11-10T10:00:00.000Z",
      storageKey: "private-storage-object",
    },
    {
      id: "other-file",
      entryId: "other-entry",
      fileName: "outro.pdf",
      contentType: "application/pdf",
      size: 1,
      recordedAt: "2026-11-10T10:00:00.000Z",
      storageKey: "x",
    },
  ] as never,
});
const accounts = [
  {
    id: accountId,
    nickname: "Conta sintética",
    institutionId: "bb",
    currency: "BRL",
    archived: false,
    version: 1,
    connectionReference: "account-private-ref",
  },
] as never;

describe("movement detail", () => {
  it("keeps a safe return, converts its legs and lists only its files, newest first", () => {
    const body = entryDetailPage(
      ledger(),
      accounts,
      "synthetic-entry",
      `accountId=${accountId}&fromAccountId=${accountId}&accountView=expense`,
    );
    expect(body.backHref).toBe(`/app/accounts/${accountId}?view=expense`);
    expect(body.entry).toMatchObject({
      id: "synthetic-entry",
      version: 4,
      description: "Compra de teste sintética",
      reconciliationId: false,
      origin: {
        original: {
          description: "Descrição original sintética",
          payee: "Nome original sintético",
        },
      },
    });
    expect(body.legs).toEqual([
      {
        accountId,
        date: "2026-11-10",
        amount: "-12.50",
        currency: "BRL",
        converted: {
          value: "-12.50",
          rate: "1",
          rateDate: "2026-11-10",
          source: null,
        },
      },
    ]);
    expect(body.files.map((file) => file.id)).toEqual([
      "synthetic-file",
      "older-file",
    ]);
    expect(body.files[0]).toEqual({
      id: "synthetic-file",
      fileName: "recibo-sintetico.pdf",
      contentType: "application/pdf",
      size: 2048,
    });
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("must-not-leave-server");
    expect(serialized).not.toContain("999.99");
    expect(serialized).not.toContain("external-secret-reference");
    expect(serialized).not.toContain("private-storage-object");
    expect(serialized).not.toContain("account-private-ref");
  });

  it("never builds a return to an account outside the list", () => {
    const stranger = "00000000-0000-4000-8000-000000000009";
    expect(
      entryDetailPage(
        ledger(),
        accounts,
        "synthetic-entry",
        `fromAccountId=${stranger}&accountView=expense`,
      ).backHref,
    ).toBe("/app/transactions");
  });

  it("is notFound for a movement outside the ledger", () => {
    expect(() =>
      entryDetailPage(ledger(), accounts, "missing-entry", ""),
    ).toThrow(expect.objectContaining({ code: "notFound" }));
  });
});

describe("organization", () => {
  it("counts each label once per record, across splits and tags", () => {
    expect(
      labelUsage([
        { amount: "10.00", categoryId: "c1", splits: null, tagIds: ["t1"] },
        {
          amount: "30.00",
          categoryId: null,
          splits: [
            { id: "s1", categoryId: "c1", amount: "10.00", note: "" },
            { id: "s2", categoryId: "c2", amount: "20.00", note: "" },
          ],
          tagIds: ["t1", "t1"],
        },
      ] as never),
    ).toEqual({ c1: 2, c2: 1, t1: 2 });
  });

  it("orders rules by priority, then name", () => {
    expect(
      rulesInOrder([
        { name: "b", priority: 2 },
        { name: "b", priority: 1 },
        { name: "a", priority: 2 },
      ] as never).map((rule) => `${rule.priority}${rule.name}`),
    ).toEqual(["1b", "2a", "2b"]);
  });
});

describe("movements related to the open one", () => {
  const other = (id: string, over: Partial<Entry>) =>
    ({ ...entry, id, ...over }) as Entry;
  const related = (entries: Entry[]) =>
    entryDetailPage(
      { ...ledger(), entries: [entry, ...entries] },
      [
        {
          id: accountId,
          nickname: "Conta sintética",
          institutionId: null,
          currency: "BRL",
          type: "checking",
        },
      ],
      entry.id,
      "",
    ).related;

  it("lists the latest ones of the same payee, without case or accents, and never itself", () => {
    const result = related([
      ...Array.from({ length: 6 }, (_, index) =>
        other(`same-${index}`, {
          payee: "MERCADO SINTETICO",
          date: `2026-10-0${index + 1}`,
        }),
      ),
      other("another", { payee: "Outra loja", categoryId: null }),
    ]);
    expect(result).toMatchObject({ by: "payee", name: "Mercado sintético" });
    expect(result!.result.entries.map((item) => item.id)).toEqual([
      "same-5",
      "same-4",
      "same-3",
      "same-2",
      "same-1",
    ]);
  });

  it("falls back to the same category in the same month", () => {
    const result = related([
      other("category", { payee: "Outra loja", date: "2026-11-02" }),
      other("older", { payee: "Outra loja", date: "2026-10-02" }),
    ]);
    expect(result).toMatchObject({
      by: "category",
      name: "Categoria sintética",
      month: "2026-11",
    });
    expect(result!.result.entries.map((item) => item.id)).toEqual(["category"]);
  });

  it("falls back to the same account, the nearest in date first to stay", () => {
    const unlike = { payee: "Outra loja", categoryId: null };
    const result = related([
      ...Array.from({ length: 6 }, (_, index) =>
        other(`near-${index}`, { ...unlike, date: `2026-10-0${index + 1}` }),
      ),
      other("elsewhere", { ...unlike, accountId: "another-account" }),
    ]);
    expect(result).toMatchObject({ by: "account", name: "Conta sintética" });
    expect(result!.result.entries.map((item) => item.id)).toEqual([
      "near-5",
      "near-4",
      "near-3",
      "near-2",
      "near-1",
    ]);
  });

  it("says nothing about the only movement of an account", () => {
    expect(
      related([
        other("another", {
          payee: "Outra loja",
          categoryId: null,
          accountId: "another-account",
        }),
      ]),
    ).toBeNull();
  });
});
