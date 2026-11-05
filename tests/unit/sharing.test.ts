import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import {
  Sharing,
  type SharingState,
  type SharingRepository,
} from "@/modules/sharing/application/sharing";
import { me } from "@/modules/sharing/domain/sharing";

async function setup() {
  const workspace = new SyntheticWorkspace();
  const session = workspace.start().token;
  const accounts = new Accounts(workspace, workspace);
  const account = await accounts.create(session, {
    nickname: "Conta sintética",
    institutionId: "bb",
    type: "checking",
    currency: "BRL",
    favorite: false,
  });
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => "2026-11-04T12:00:00Z",
  });
  let state: SharingState = { expenses: [], obligations: [] };
  const repository: SharingRepository = {
    read: async () => structuredClone(state),
    change: async (_context, change) => {
      const next = structuredClone(state);
      const result = change(next);
      state = next;
      return result;
    },
    changeWithLedger: async (_context, ledgerContext, change) =>
      workspace.changeLedger(ledgerContext, (ledgerState) => {
        const next = structuredClone(state);
        const result = change(next, ledgerState);
        state = next;
        return result;
      }),
  };
  const sharing = new Sharing(
    workspace,
    repository,
    workspace,
    ledger,
    randomUUID,
  );
  const obligation = (over = {}) =>
    sharing.createObligation(session, {
      requestId: randomUUID(),
      debtor: "Pessoa sintética",
      creditor: me,
      amount: "100.00",
      date: "2026-11-04",
      description: "Valor sintético",
      ...over,
    });
  const payment = (over = {}) => ({
    requestId: randomUUID(),
    person: "Pessoa sintética",
    accountId: account.id,
    date: "2026-11-04",
    amount: "30.00",
    ...over,
  });
  return { workspace, session, ledger, sharing, obligation, payment };
}

describe("personal obligations and shared expenses", () => {
  it("records both directions without creating an expense or ledger movement", async () => {
    const app = await setup();
    await app.obligation();
    await app.obligation({
      debtor: me,
      creditor: "Outra pessoa sintética",
      amount: "40",
    });
    const result = await app.sharing.overview(app.session);
    expect(result.expenses).toEqual([]);
    expect(result.balances).toEqual([
      { person: "Outra pessoa sintética", balance: "-40.00" },
      { person: "Pessoa sintética", balance: "100.00" },
    ]);
    expect((await app.ledger.query(app.session, {})).entries).toEqual([]);
    expect(result.obligations[0]).not.toHaveProperty("shares");
  });
  it.each([
    { debtor: me, creditor: me },
    { debtor: "A", creditor: "B" },
    { debtor: "  " },
    { amount: "0" },
    { amount: "-1" },
    { amount: "1.001" },
    { date: "2026-02-30" },
    { entryId: randomUUID() },
    { participants: [{ person: me }] },
  ])("rejects an invalid obligation: %j", async (over) => {
    const app = await setup();
    await expect(app.obligation(over)).rejects.toMatchObject({
      code: "invalid",
    });
  });
  it("settles partially and exactly, keeping reimbursements out of income and expenses", async () => {
    const app = await setup();
    const item = await app.obligation();
    const request = app.payment();
    const first = await app.sharing.settle(app.session, item.id, request);
    expect(await app.sharing.settle(app.session, item.id, request)).toEqual(
      first,
    );
    expect((await app.sharing.overview(app.session)).obligations[0]?.open).toBe(
      "70.00",
    );
    await expect(
      app.sharing.settle(
        app.session,
        item.id,
        app.payment({ amount: "70.01" }),
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await app.sharing.settle(
      app.session,
      item.id,
      app.payment({ amount: "70" }),
    );
    const result = await app.sharing.overview(app.session);
    expect(result.obligations[0]?.open).toBe("0.00");
    expect(result.balances).toEqual([
      { person: "Pessoa sintética", balance: "0.00" },
    ]);
    const movements = await app.ledger.query(app.session, {});
    expect(movements.entries).toHaveLength(2);
    expect(
      movements.entries.every(
        (e) => e.kind === "reimbursement" && e.direction === "in",
      ),
    ).toBe(true);
    expect(movements.totals).toMatchObject({
      income: "0.00",
      expense: "0.00",
      result: "0.00",
    });
  });
  it("records outgoing payments and rejects the wrong person without moving cash", async () => {
    const app = await setup();
    const item = await app.obligation({
      debtor: me,
      creditor: "Pessoa sintética",
    });
    await expect(
      app.sharing.settle(app.session, item.id, app.payment({ person: me })),
    ).rejects.toMatchObject({ code: "invalid" });
    await app.sharing.settle(app.session, item.id, app.payment());
    expect((await app.sharing.overview(app.session)).balances).toEqual([
      { person: "Pessoa sintética", balance: "-70.00" },
    ]);
    expect((await app.ledger.query(app.session, {})).entries[0]).toMatchObject({
      kind: "reimbursement",
      direction: "out",
      amount: "30.00",
    });
  });
  it("preserves shares, disbursement and my share and combines balances with obligations", async () => {
    const app = await setup();
    const split = await app.sharing.create(app.session, {
      requestId: randomUUID(),
      entryId: null,
      description: "Jantar sintético",
      date: "2026-11-04",
      total: "100",
      method: "equal",
      paidBy: me,
      participants: [
        { person: me, value: null },
        { person: "Pessoa sintética", value: null },
      ],
    });
    await app.obligation({
      debtor: me,
      creditor: "Pessoa sintética",
      amount: "20",
    });
    await expect(
      app.sharing.settle(app.session, split.id, app.payment({ person: me })),
    ).rejects.toMatchObject({ code: "invalid" });
    await app.sharing.settle(app.session, split.id, app.payment());
    const result = await app.sharing.overview(app.session);
    expect(result.expenses[0]).toMatchObject({
      disbursed: "100.00",
      myShare: "50.00",
      shares: { [me]: "50.00", "Pessoa sintética": "50.00" },
    });
    expect(result.balances).toEqual([
      { person: "Pessoa sintética", balance: "0.00" },
    ]);
  });
  it("does not attach a repeated payment to a second record and protects settled records from deletion", async () => {
    const app = await setup();
    const item = await app.obligation();
    const other = await app.obligation();
    const request = app.payment();
    await app.sharing.settle(app.session, item.id, request);
    await expect(
      app.sharing.settle(app.session, other.id, request),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      app.sharing.settle(app.session, item.id, { ...request, amount: "31" }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      app.sharing.remove(app.session, item.id),
    ).rejects.toMatchObject({ code: "conflict" });
    await app.sharing.remove(app.session, other.id);
    expect((await app.sharing.overview(app.session)).obligations).toHaveLength(
      1,
    );
    expect((await app.ledger.query(app.session, {})).entries).toHaveLength(1);
  });
  it("makes creation idempotent and rejects a changed request", async () => {
    const app = await setup();
    const requestId = randomUUID();
    const item = await app.obligation({ requestId });
    expect(await app.obligation({ requestId })).toEqual(item);
    await expect(
      app.obligation({ requestId, amount: "120" }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      app.sharing.createObligation(undefined, {}),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });
});
