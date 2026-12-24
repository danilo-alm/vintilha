// Quais cálculos da tela crescem demais, sem banco nem cifra. Só dados sintéticos em memória.
//   node --import tsx scripts/medicao-dados-cifrados/tela.mts 5000
import { randomUUID } from "node:crypto";
import { suggestRecurrences } from "@/modules/planning/domain/recurrence";
import { filtersSchema } from "@/modules/transactions/contracts/validation";
import {
  Money,
  duplicateCandidates,
  emptyLedgerState,
  transferCandidates,
  type Entry,
  type EntryDetails,
  type TransferCandidate,
} from "@/modules/transactions/domain/ledger";
import { ledgerQuery } from "@/modules/transactions/read-models/query";

const size = Number(process.argv[2] ?? 5000);
// Poucos valores diferentes criam muitos pares e empates, para comparar os resultados.
const values = Number(process.argv[3] ?? 60_000);
let seed = 7;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const accounts = Array.from({ length: 4 }, (_, i) => ({
  id: randomUUID(),
  institutionId: null,
  nickname: `Conta ${i}`,
}));
const months = Math.max(1, Math.round(size / 333));
const entries: Entry[] = Array.from({ length: size }, (_, i) => {
  const draw = random();
  const kind = draw < 0.06 ? "transfer" : draw < 0.18 ? "income" : "expense";
  const date = new Date(Date.now() - (i / size) * months * 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const details: EntryDetails = {
    kind,
    amount: (1 + Math.floor(random() * values) / 100).toFixed(2),
    currency: "BRL",
    accountId: accounts[Math.floor(random() * 3)]!.id,
    destinationAccountId: kind === "transfer" ? accounts[3]!.id : null,
    date,
    destinationDate: kind === "transfer" ? date : null,
    description: `Loja ${Math.floor(random() * 40)} compra ${i}`,
    payee: random() < 0.5 ? `Loja ${Math.floor(random() * 40)}` : "",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
  };
  return {
    ...details,
    id: randomUUID(),
    tenantId: "",
    version: 1,
    origin: {
      type: "manual",
      recordedAt: `${date}T12:00:00Z`,
      original: details,
    },
    history: [],
  };
});
const time = <T,>(name: string, operation: () => T) => {
  const start = performance.now();
  const out = operation();
  console.log(`${size}\t${name}\t${Math.round(performance.now() - start)} ms`);
  return out;
};
const state = { ...emptyLedgerState(), entries };
time("aquecimento", () =>
  ledgerQuery(state, accounts, filtersSchema.parse({})),
);
time("consulta de todos os lançamentos", () =>
  ledgerQuery(state, accounts, filtersSchema.parse({})),
);
const today = time("possíveis transferências (hoje)", () =>
  transferCandidates(entries),
);
time("possíveis duplicados", () => duplicateCandidates(entries));
time("sugestões de recorrência", () =>
  suggestRecurrences(entries as never, [] as never, [] as never),
);

/** Mesma regra; só compara valores de receitas cuja data já está dentro da janela. */
function nearby(list: readonly Entry[], windowDays = 3): TransferCandidate[] {
  const number = (day: string) =>
    Math.round(new Date(`${day}T00:00:00Z`).getTime() / 86_400_000);
  const open = list.filter(
    (e) => !e.cardPayment && !e.reconciliationId && e.status === "posted",
  );
  const byDay = new Map<number, Entry[]>();
  for (const e of open)
    if (e.kind === "income") {
      const day = number(e.date);
      byDay.set(day, [...(byDay.get(day) ?? []), e]);
    }
  const used = new Set<string>(),
    out: TransferCandidate[] = [];
  for (const expense of open
    .filter((e) => e.kind === "expense")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const day = number(expense.date);
    let match: Entry | undefined,
      apart = 0;
    for (; apart <= windowDays && !match; apart++)
      match = [...new Set([day - apart, day + apart])]
        .flatMap((d) => byDay.get(d) ?? [])
        .filter(
          (i) =>
            !used.has(i.id) &&
            i.accountId !== expense.accountId &&
            i.currency === expense.currency &&
            new Money(i.amount).eq(expense.amount),
        )
        .sort((a, b) => a.id.localeCompare(b.id))[0];
    if (!match) continue;
    used.add(match.id);
    out.push({
      outflowId: expense.id,
      inflowId: match.id,
      amount: new Money(expense.amount).toFixed(2),
      daysApart: Math.abs(number(match.date) - day),
    });
  }
  return out;
}
const faster = time("possíveis transferências (só datas próximas)", () =>
  nearby(entries),
);
console.log(
  `${size}\tmesmo resultado nas transferências: ${JSON.stringify(today) === JSON.stringify(faster)} (${today.length} pares)`,
);
