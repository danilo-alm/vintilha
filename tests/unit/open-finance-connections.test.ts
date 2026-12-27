import { describe, expect, it } from "vitest";
import {
  connectionDetail,
  connectionsPage,
  connectionState,
  connectionView,
  firstDay,
  nextStep,
  type ConnectionView,
} from "@/modules/open-finance/read-models/connections";
import {
  arrivalOf,
  banksShown,
  banksToConnect,
  candidatesFor,
  importQuestions,
  importSelections,
  nextQuestion,
  noAnswers,
  type ImportPreview,
  type PreviewResource,
} from "@/modules/open-finance/read-models/connect-flow";
import { todayInBrazil } from "@/lib/brazil-date";
import type {
  FinanceConnection,
  FinanceInstitution,
  FinanceResource,
} from "@/modules/open-finance/ports";

const calendar = {
  today: "2026-12-26",
  dayOf: (instant: string) => todayInBrazil(new Date(instant)),
};
const result = {
  created: 3,
  associated: 0,
  updated: 0,
  duplicates: 0,
  review: 0,
  failed: 0,
  partial: false,
};
const bank = (patch: Partial<ConnectionView> = {}): ConnectionView => ({
  id: "synthetic",
  institutionId: "bank",
  institutionName: "Banco Sintético",
  catalogId: null,
  status: "authorised",
  products: ["accounts"],
  partial: false,
  awaitingResources: false,
  revokePending: false,
  acceptedAt: "2026-06-01T12:00:00.000Z",
  confirmedAt: "2026-06-01T12:00:00.000Z",
  lastConsultedAt: "2026-12-26T17:10:00.000Z",
  nextSyncAt: "2026-12-26T20:10:00.000Z",
  lastResult: result,
  since: "2026-06-26",
  links: [{ kind: "account", localId: "account", count: 1 }],
  readings: [],
  ...patch,
});
const page = (...connections: ConnectionView[]) =>
  connectionsPage({ connections, linkage: "consent" }, calendar);

describe("state of a connected bank", () => {
  it.each([
    ["current", {}],
    ["disconnecting", { revokePending: true, status: "expired" }],
    ["disconnected", { status: "revoked" }],
    ["authorise", { status: "pending", confirmedAt: null }],
    ["refused", { status: "rejected", confirmedAt: null }],
    ["stopped", { status: "expired" }],
    ["import", { confirmedAt: null }],
    ["reading", { confirmedAt: null, awaitingResources: true }],
    ["incomplete", { partial: true }],
    ["incomplete", { lastResult: { ...result, failed: 1 } }],
    // Yesterday's last reading is still in time; the day before is not.
    ["current", { lastConsultedAt: "2026-12-25T10:00:00.000Z" }],
    ["stopped", { lastConsultedAt: "2026-12-24T10:00:00.000Z" }],
  ] as const)("is %s for %o", (state, patch) => {
    expect(connectionState(bank(patch), calendar)).toBe(state);
  });
  it("counts days in Brazil, not in UTC", () => {
    // 01:30 UTC on the 26th is still the 25th here.
    const late = bank({ lastConsultedAt: "2026-12-26T01:30:00.000Z" });
    expect(page(late).items[0]!.behind).toBe(1);
  });
  it.each([
    [{}, "consent", "update"],
    [{ confirmedAt: null }, "consent", "resume"],
    [{ status: "pending", confirmedAt: null }, "consent", "resume"],
    [{ status: "expired" }, "consent", "connect"],
    // At the provider the person resolves it there, and here it is only read again.
    [{ status: "expired" }, "linked", "update"],
    [{ status: "revoked" }, "linked", "connect"],
    [{ status: "rejected" }, "consent", "connect"],
    [{ revokePending: true }, "consent", null],
  ] as const)("offers the next step of %o when %s", (patch, linkage, step) => {
    expect(nextStep(bank(patch), linkage)).toBe(step);
  });
});

describe("banks on one axis", () => {
  it("places the first and the last day over twelve months and marks what is missing", () => {
    const view = page(
      bank(),
      bank({
        id: "stopped",
        status: "expired",
        lastConsultedAt: "2026-11-18T23:00:00.000Z",
        since: "2024-01-01",
      }),
    );
    expect(view.items.map(({ connection }) => connection.id)).toEqual([
      "stopped",
      "synthetic",
    ]);
    expect(view).toMatchObject({ current: 1, late: { behind: 38 } });
    const [stopped, current] = view.lines;
    // Older than the axis starts at its edge.
    expect(stopped!.coverage).toEqual({ from: 0, to: 89.59, stopped: true });
    expect(current!.coverage).toEqual({ from: 49.86, to: 100, stopped: false });
    expect(view.months.map(({ month }) => month)).toEqual([
      "2026-01",
      "2026-03",
      "2026-05",
      "2026-07",
      "2026-09",
      "2026-11",
    ]);
  });
  it("leaves out of the count a bank that brought nothing or was disconnected", () => {
    const view = page(
      bank(),
      bank({ id: "gone", status: "revoked" }),
      bank({ id: "new", confirmedAt: null, links: [] }),
    );
    expect(view.lines).toHaveLength(1);
    expect(view.items).toHaveLength(3);
    expect(view.late).toBeNull();
  });
  it("adds up what came in today only", () => {
    const reading = { entries: 2, review: 0, failed: 0 };
    const [item] = page(
      bank({
        readings: [
          { ...reading, at: "2026-12-26T17:10:00.000Z" },
          { ...reading, at: "2026-12-26T14:10:00.000Z" },
          { ...reading, at: "2026-12-26T02:00:00.000Z" },
        ],
      }),
    ).items;
    expect(item!.entriesToday).toBe(4);
  });
  it("draws one bank over its own history, and nothing for one that does not exist", () => {
    const view = { connections: [bank()], linkage: "consent" as const };
    expect(connectionDetail(view, "synthetic", calendar)).toMatchObject({
      since: "2026-06-26",
      coverage: { from: 0, to: 100, stopped: false },
    });
    expect(connectionDetail(view, "other", calendar)).toBeNull();
  });
  it("starts at the confirmation when the bank sent no dated movement", () => {
    expect(page(bank({ since: null })).items[0]!.since).toBe("2026-06-01");
  });
});

describe("what the server tells about a connection", () => {
  const resource = (...dates: string[]) =>
    ({
      currency: "BRL",
      balance: "987.65",
      transactions: dates.map((date) => ({ date, amount: "12.34" })),
    }) as unknown as FinanceResource;
  const connection = {
    id: "synthetic",
    externalId: "consent-reference",
    institutionId: "bank",
    institutionName: "Banco Sintético",
    status: "authorised",
    products: ["accounts"],
    since: null,
    selections: [
      { externalId: "a", localId: "broker", kind: "investment" },
      { externalId: "b", localId: "broker", kind: "investment" },
      { externalId: "c", localId: "account", kind: "account" },
    ],
    preview: { resources: [resource("2026-10-02", "", "2026-09-01")] },
    runs: [
      { at: "2026-12-25T10:00:00.000Z", result },
      { at: "2026-12-26T10:00:00.000Z", result, entries: 1 },
    ],
  } as unknown as FinanceConnection;

  it("groups the records, puts the newest reading first and carries no value nor reference", () => {
    const view = connectionView(connection, "nubank");
    expect(view).toMatchObject({
      catalogId: "nubank",
      since: "2026-09-01",
      links: [
        { kind: "investment", localId: "broker", count: 2 },
        { kind: "account", localId: "account", count: 1 },
      ],
    });
    expect(view.readings.map(({ entries }) => entries)).toEqual([1, 3]);
    expect(JSON.stringify(view)).not.toMatch(/987\.65|12\.34|reference/u);
  });
  it("keeps the records of before while the bank is authorized again", () => {
    const earlier = connection.selections;
    expect(
      connectionView({ ...connection, selections: [], earlier }, null).links,
    ).toHaveLength(2);
  });
  it("never moves the first day forward", () => {
    const kept = { since: "2026-08-01", preview: null };
    expect(firstDay(kept, [resource("2026-10-01")])).toBe("2026-08-01");
    expect(firstDay(kept, [resource("2026-07-01")])).toBe("2026-07-01");
    expect(firstDay({ since: null, preview: null })).toBeNull();
  });
});

const institution = (
  id: string,
  name: string,
  patch: Partial<FinanceInstitution> = {},
): FinanceInstitution => ({
  id,
  name,
  type: "personal",
  products: ["accounts"],
  ...patch,
});
const account: PreviewResource = {
  externalId: "account",
  kind: "account",
  name: "Conta",
  currency: "BRL",
  balance: "100.10",
};
const card: PreviewResource = {
  ...account,
  externalId: "card",
  kind: "card",
  balance: "30.05",
};
const preview = (...resources: PreviewResource[]): ImportPreview => ({
  id: "synthetic",
  revision: "revision",
  queriedAt: "2026-12-26T12:00:00.000Z",
  status: "authorised",
  warnings: [],
  resources,
});
const mine = [{ id: "mine", nickname: "Minha conta" }];

describe("choosing a bank", () => {
  const banks = banksToConnect({
    institutions: [
      institution("z", "Zeta Sintético", {
        organizationName: "Organização Sintética",
      }),
      institution("company", "Empresa", { type: "business" }),
      institution("nu", "Nu Pagamentos - Nubank"),
      institution("here", "Já conectado"),
      institution("gone", "Desconectado"),
    ],
    connections: [
      bank({ institutionId: "here" }),
      bank({ institutionId: "gone", status: "revoked" }),
    ],
  });
  it("offers the likely ones first, without companies and without what is here", () => {
    expect(banksShown(banks, "").map(({ id }) => id)).toEqual([
      "nu",
      "z",
      "gone",
    ]);
  });
  it("finds by the name of the organization, without accents", () => {
    expect(banksShown(banks, "organizacao").map(({ id }) => id)).toEqual(["z"]);
    expect(banksShown(banks, "inexistente")).toEqual([]);
  });
});

describe("what only the person knows", () => {
  it("asks nothing when the bank told everything, and leaves other currencies out", () => {
    const all = preview(
      account,
      { ...card, terms: { closingDay: 1, dueDay: 8 } },
      { ...account, externalId: "known", localId: "mine" },
      { ...account, externalId: "abroad", currency: "USD" },
    );
    expect(nextQuestion(all, noAnswers)).toBeNull();
    expect(importSelections(all, noAnswers)).toEqual([
      { externalId: "account", localId: null, create: true },
      { externalId: "card", localId: null, create: true },
      { externalId: "known", localId: "mine", create: false },
    ]);
  });
  it("offers one record to a single resource", () => {
    const other = { ...account, externalId: "other", candidates: mine };
    const both = preview({ ...account, candidates: mine }, other);
    const answers = { ...noAnswers, known: { account: "mine" } };
    expect(candidatesFor(other, answers)).toEqual([]);
    expect(nextQuestion(both, answers)).toBeNull();
    expect(
      nextQuestion(both, { ...noAnswers, known: { account: null } })?.key,
    ).toBe("known:other");
  });
  it("asks for the days of a card only while it is a new one", () => {
    const one = preview({ ...card, candidates: mine });
    expect(importQuestions(one, noAnswers).map(({ type }) => type)).toEqual([
      "known",
      "days",
    ]);
    const joined = { ...noAnswers, known: { card: "mine" } };
    expect(nextQuestion(one, joined)).toBeNull();
    const created = {
      known: { card: null },
      days: { card: { closingDay: 31, dueDay: 7 } },
    };
    expect(importSelections(one, created)).toEqual([
      {
        externalId: "card",
        localId: null,
        create: true,
        closingDay: 31,
        dueDay: 7,
      },
    ]);
  });
});

describe("what arrived", () => {
  it("closes the sum exactly, with the card taken away", () => {
    const arrival = arrivalOf(
      preview(
        { ...account, balance: "0.10", transactions: 2, from: "2026-05-02" },
        { ...account, externalId: "b", balance: "0.20", from: "2026-04-01" },
        { ...card, transactions: 5, from: null },
      ),
    );
    expect(arrival).toEqual({
      lines: [
        { kind: "account", count: 2, value: "0.30" },
        { kind: "card", count: 1, value: "30.05" },
      ],
      total: "-29.75",
      entries: 7,
      since: "2026-04-01",
    });
  });
  it("gives no total when a value is unknown, instead of taking it as zero", () => {
    const arrival = arrivalOf(preview(account, { ...card, balance: null }));
    expect(arrival.total).toBeNull();
    expect(arrival.lines[1]!.value).toBeNull();
  });
});
