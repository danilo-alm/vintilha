import { randomUUID } from "node:crypto";
import { captureCommits } from "@/adapters/postgres/committed-changes";
import { withRequestSession } from "@/adapters/identity/request-session";
import { withClientIds } from "@/adapters/postgres/client-ids";
import type { Aberto, Pessoa } from "./ambiente.mts";

export const movements = [
  "accounts.accounts",
  "ledger.entries",
  "ledger.labels",
  "ledger.rules",
  "ledger.views",
  "ledger.batches",
  "ledger.rates",
  "ledger.reviewDismissals",
  "ledger.attachments",
  "ledger.reconciliations",
];
/** O que o Início pede (`everything` em src/lib/entity-selectors.ts). */
export const home = [
  ...movements,
  "balances.references",
  "ledger.imports",
  "cards.cards",
  "cards.charges",
  "cards.obligations",
  "planning.budgets",
  "planning.goals",
  "planning.recurrences",
  "planning.scenarios",
  "planning.dismissals",
  "planning.envelopes",
  "investments.assets",
  "investments.declarations",
  "investments.quotes",
  "investments.incomes",
  "investments.netWorthItems",
  "investments.operations",
  "investments.events",
];

/** Leitura como a rota /api/sync/snapshot: autorização, transação e JSON. */
export async function snapshot(
  app: Aberto,
  person: Pessoa,
  collections: string[],
) {
  return withRequestSession(async () => {
    await app.access.authorize(person.cookie, "accounts:read");
    return JSON.stringify(
      await app.services.sync.snapshot(person.cookie, {
        collections: collections.join(","),
      }),
    );
  });
}
/** Escrita como `privateHttp`: autoriza, executa e devolve as entidades alteradas. */
export async function write<T>(
  app: Aberto,
  person: Pessoa,
  operation: () => Promise<T>,
) {
  return withRequestSession(async () => {
    await app.access.authorize(person.cookie, "accounts:write");
    const { result, committed } = await withClientIds([], () =>
      captureCommits(operation),
    );
    const sync =
      committed.cursor === null
        ? undefined
        : await app.services.sync.written(person.cookie, {
            cursor: committed.cursor,
            changes: committed.changes,
          });
    return { result, sync, body: JSON.stringify({ entry: result, sync }) };
  });
}
export const details = (person: Pessoa, n: number | string = 0) => ({
  kind: "expense",
  amount: "42.90",
  currency: "BRL",
  accountId: person.accountIds[0]!,
  destinationAccountId: null,
  date: new Date().toISOString().slice(0, 10),
  destinationDate: null,
  description: `Medição ${n}`,
  payee: "Loja medida",
  notes: "",
  categoryId: person.categoryIds[0]!,
  tagIds: [],
  status: "posted",
});
export const create = (app: Aberto, person: Pessoa, n: number | string = 0) =>
  write(app, person, () =>
    app.services.ledger.create(person.cookie, {
      requestId: randomUUID(),
      details: details(person, n),
    }),
  );
const csv = (lines: number, tag: string) =>
  [
    "data,descricao,valor",
    ...Array.from(
      { length: lines },
      (_, i) =>
        `${new Date(Date.now() - (i % 30) * 86_400_000).toISOString().slice(0, 10)},Importado ${tag} linha ${i},-${(1 + i / 100).toFixed(2)}`,
    ),
  ].join("\n");
export const importFile = (
  app: Aberto,
  person: Pessoa,
  lines: number,
  tag = randomUUID(),
) =>
  write(app, person, () =>
    app.services.imports.commit(person.cookie, {
      requestId: randomUUID(),
      format: "csv",
      fileName: "medicao.csv",
      content: csv(lines, tag),
      target: { type: "account", id: person.accountIds[0]! },
      options: {
        delimiter: ",",
        hasHeader: true,
        dateFormat: "yyyy-mm-dd",
        decimalSeparator: ".",
        mapping: { date: 0, description: 1, amount: 2 },
      },
      decisions: [],
    }),
  );
