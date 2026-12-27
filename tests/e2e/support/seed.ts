import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { todayInBrazil } from "@/lib/brazil-date";
import { me } from "@/modules/sharing/domain/sharing";
import { api } from "./harness";

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

export const accountInput = (extra: object = {}) => ({
  nickname: "Conta sintética",
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
  ...extra,
});
export const entryInput = (accountId: string, extra: object = {}) => ({
  requestId: randomUUID(),
  details: {
    kind: "expense",
    amount: "25.50",
    currency: "BRL",
    accountId,
    destinationAccountId: null,
    date: todayInBrazil(),
    destinationDate: null,
    description: "Movimento sintético",
    payee: "",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
    ...extra,
  },
});

export async function seedAccount(context: BrowserContext, extra: object = {}) {
  const { account } = await api(context).post(
    "/api/accounts",
    accountInput(extra),
    201,
  );
  return account as { id: string; nickname: string; version: number };
}
export async function seedBalance(
  context: BrowserContext,
  accountId: string,
  amount = "1500.50",
) {
  await api(context).put(`/api/accounts/${accountId}/balance`, {
    version: null,
    date: daysAgo(30),
    amount,
    note: "",
  });
}
export async function seedEntry(
  context: BrowserContext,
  accountId: string,
  extra: object = {},
) {
  const { entry } = await api(context).post(
    "/api/ledger/entries",
    entryInput(accountId, extra),
    201,
  );
  return entry as { id: string };
}

/** Every kind of record a page can show, so audits read populated screens rather than empty ones. */
export async function seedFinancialSpace(context: BrowserContext) {
  const { post } = api(context);
  const today = todayInBrazil();
  const month = today.slice(0, 7);
  const account = await seedAccount(context);
  const broker = await seedAccount(context, {
    nickname: "Corretora sintética",
    type: "investment",
  });
  await seedBalance(context, account.id);
  const entry = await seedEntry(context, account.id);
  await seedEntry(context, account.id, {
    kind: "income",
    amount: "3200.00",
    description: "Receita sintética",
  });
  const { card } = await post(
    "/api/cards",
    {
      nickname: "Cartão sintético",
      institutionId: "nubank",
      last4: "1234",
      product: "",
      closingDay: 10,
      dueDay: 17,
      creditLimit: "5000.00",
      payAccountId: account.id,
      currency: "BRL",
    },
    201,
  );
  const { charge } = await post(
    `/api/cards/${card.id}/charges`,
    {
      requestId: randomUUID(),
      details: {
        kind: "purchase",
        date: today,
        description: "Compra sintética",
        merchant: "Loja",
        amount: "100.00",
        installments: 3,
        installmentNumber: null,
        firstCycle: month,
        categoryId: null,
        refundOf: null,
      },
    },
    201,
  );
  await post(
    "/api/planning/goals",
    {
      kind: "goal",
      name: "Meta sintética",
      target: "1200.00",
      deadline: null,
      priority: 1,
      accountId: account.id,
      categoryId: null,
      emergencyMonths: null,
      essentialCategoryIds: [],
      essentialMonthly: null,
    },
    201,
  );
  const { asset } = await post(
    "/api/investments/assets",
    {
      name: "Fundo sintético",
      ticker: "FICT11",
      assetClass: "fii",
      listed: true,
      currency: "BRL",
    },
    201,
  );
  await post("/api/investments/operations", {
    assetId: asset.id,
    accountId: broker.id,
    type: "buy",
    date: daysAgo(10),
    quantity: "10",
    unitPrice: "100",
    costs: "1.00",
    note: "",
  });
  const { reconciliation } = await post("/api/reconciliations", {
    requestId: randomUUID(),
    accountId: account.id,
    from: daysAgo(30),
    to: today,
    statementBalance: "4675.00",
  });
  const { batch } = await post("/api/imports", {
    requestId: randomUUID(),
    decisions: [],
    format: "csv",
    fileName: "extrato-sintetico.csv",
    content: `data;descricao;valor\n${today};Importada;-1.00\nruim;Rejeitada;1.00`,
    target: { type: "account", id: account.id },
    options: {
      hasHeader: true,
      delimiter: ";",
      dateFormat: "yyyy-mm-dd",
      decimalSeparator: ".",
      mapping: { date: 0, description: 1, amount: 2 },
    },
  });
  const { version: report } = await post("/api/reports/versions", {
    type: "summary",
    from: `${month}-01`,
    to: today,
  });
  const { expense: shared } = await post("/api/sharing", {
    requestId: randomUUID(),
    entryId: null,
    description: "Jantar sintético",
    date: today,
    total: "100",
    method: "equal",
    paidBy: me,
    participants: [
      { person: me, value: null },
      { person: "Pessoa sintética", value: null },
    ],
  });
  return {
    account,
    broker,
    entry,
    card,
    charge,
    asset,
    reconciliation,
    batch,
    report,
    shared,
  };
}
export type FinancialSpace = Awaited<ReturnType<typeof seedFinancialSpace>>;

/** The URL each declared page is visited at. A page missing here fails the coverage test. */
export const pageUrls = (space: FinancialSpace): Record<string, string[]> => ({
  "/app": ["/app"],
  "/app/accounts": ["/app/accounts"],
  "/app/accounts/[id]": [`/app/accounts/${space.account.id}`],
  "/app/accounts/[id]/edit": [`/app/accounts/${space.account.id}/edit`],
  "/app/accounts/new": ["/app/accounts/new"],
  "/app/accounts/rates": ["/app/accounts/rates"],
  "/app/cards": ["/app/cards"],
  "/app/cards/[id]": [`/app/cards/${space.card.id}`],
  "/app/cards/[id]/charges/[chargeId]": [
    `/app/cards/${space.card.id}/charges/${space.charge.id}`,
  ],
  "/app/cards/[id]/edit": [`/app/cards/${space.card.id}/edit`],
  "/app/cards/new": ["/app/cards/new"],
  "/app/connections": ["/app/connections"],
  "/app/imports": ["/app/imports"],
  "/app/imports/[id]": [`/app/imports/${space.batch.id}`],
  "/app/imports/new": ["/app/imports/new"],
  "/app/investments": ["/app/investments"],
  "/app/investments/assets/[id]": [`/app/investments/assets/${space.asset.id}`],
  "/app/investments/net-worth": ["/app/investments/net-worth"],
  "/app/notifications": ["/app/notifications"],
  "/app/notifications/preferences": ["/app/notifications/preferences"],
  "/app/organization": ["/app/organization"],
  // Only redirects to the agenda, which is audited below.
  "/app/planning": [],
  "/app/planning/agenda": [
    "/app/planning/agenda",
    "/app/planning/agenda?view=calendar",
  ],
  "/app/planning/budgets": ["/app/planning/budgets"],
  "/app/planning/budgets/envelopes": ["/app/planning/budgets/envelopes"],
  "/app/planning/goals": ["/app/planning/goals"],
  "/app/planning/projection": ["/app/planning/projection"],
  "/app/reconciliation": ["/app/reconciliation"],
  "/app/reconciliation/[id]": [
    `/app/reconciliation/${space.reconciliation.id}`,
  ],
  "/app/reports": ["/app/reports"],
  "/app/reports/[id]": [`/app/reports/${space.report.id}`],
  "/app/review": ["/app/review"],
  "/app/settings": ["/app/settings"],
  "/app/settings/api": ["/app/settings/api"],
  "/app/sharing": ["/app/sharing"],
  "/app/sharing/[id]": [`/app/sharing/${space.shared.id}`],
  "/app/transactions": ["/app/transactions"],
  "/app/transactions/[id]": [`/app/transactions/${space.entry.id}`],
  "/app/transactions/[id]/edit": [`/app/transactions/${space.entry.id}/edit`],
  "/app/transactions/evidence": [
    "/app/transactions/evidence",
    "/app/transactions/evidence?metric=expense",
  ],
  "/app/transactions/new": ["/app/transactions/new"],
  "/app/transactions/payees": ["/app/transactions/payees"],
  "/app/transactions/payees/view": [
    "/app/transactions/payees/view?name=Loja",
    "/app/transactions/payees/view?name=Inexistente",
  ],
});
