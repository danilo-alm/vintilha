import { randomBytes, randomUUID, createHash } from "node:crypto";
import { Client, Pool } from "pg";
import { hashPassword } from "better-auth/crypto";
import { LocalKeyProvider } from "@/adapters/crypto/local-key-provider";
import { RecordEnvelope } from "@/adapters/crypto/envelope";
import { TenantKeys } from "@/adapters/crypto/tenant-keys";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";
import { createIdentityAuth } from "@/adapters/identity/better-auth";
import { BetterAuthAccess } from "@/adapters/identity/access";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import { financialServices } from "@/bootstrap/financial-services";
import type {
  Entry,
  EntryDetails,
  ImportBatch,
} from "@/modules/transactions/domain/ledger";

/** Tudo que um processo filho precisa para abrir o mesmo ambiente descartável. */
export interface Ambiente {
  webUrl: string;
  keyPath: string;
  indexKey: string;
  installationId: string;
  secret: string;
  people: Pessoa[];
}
export interface Pessoa {
  name: string;
  size: number;
  cookie: string;
  tenantId: string;
  accountIds: string[];
  categoryIds: string[];
}
const origin = "http://127.0.0.1:3196";

// ---- medidores ----
export interface Medida {
  /** Tempo total no processo do servidor, sem a camada HTTP do Next. */
  total: number;
  /** Espera por consultas financeiras e de identidade (rede local, execução e leitura no driver). */
  dbFinancas: number;
  dbIdentidade: number;
  consultas: number;
  consultasIdentidade: number;
  linhas: number;
  lidoDoBanco: number;
  /** Abertura dos envelopes, com a montagem de cada registro. */
  abrir: number;
  abertos: number;
  fechados: number;
  clonar: number;
}
const zero = (): Medida => ({
  total: 0,
  dbFinancas: 0,
  dbIdentidade: 0,
  consultas: 0,
  consultasIdentidade: 0,
  linhas: 0,
  lidoDoBanco: 0,
  abrir: 0,
  abertos: 0,
  fechados: 0,
  clonar: 0,
});
let atual = zero();
const rotulos = new WeakMap<object, "financas" | "identidade">();
const conexoes = new Set<{
  connection: { stream: { bytesRead: number } };
}>();
const bytes = () =>
  [...conexoes].reduce((sum, c) => sum + c.connection.stream.bytesRead, 0);

/** Atraso de rede simulado por consulta, para imitar um banco fora da máquina. */
const latency = Number(process.env.LATENCIA_MS ?? 0);
const originalQuery = Client.prototype.query as (...args: unknown[]) => unknown;
Client.prototype.query = function (this: object, ...args: unknown[]) {
  const label = rotulos.get(this);
  const start = performance.now();
  // Os clientes do pool aqui são sempre usados com promessas, uma consulta de cada vez.
  const out =
    label && latency
      ? new Promise((done) => setTimeout(done, latency)).then(() =>
          originalQuery.apply(this, args),
        )
      : originalQuery.apply(this, args);
  if (!label || !(out instanceof Promise)) return out;
  if (label === "financas") atual.consultas++;
  else atual.consultasIdentidade++;
  return out.then((result: { rows?: unknown[] }) => {
    const spent = performance.now() - start;
    if (label === "financas") {
      atual.dbFinancas += spent;
      atual.linhas += result.rows?.length ?? 0;
    } else atual.dbIdentidade += spent;
    return result;
  });
} as typeof Client.prototype.query;
const originalClone = globalThis.structuredClone;
globalThis.structuredClone = ((value: unknown) => {
  const start = performance.now();
  const out = originalClone(value);
  atual.clonar += performance.now() - start;
  return out;
}) as typeof structuredClone;

export async function medir<T>(operation: () => Promise<T>) {
  atual = zero();
  const before = bytes();
  const start = performance.now();
  const result = await operation();
  const medida = { ...atual, total: performance.now() - start };
  medida.lidoDoBanco = bytes() - before;
  return { result, medida };
}
/** Só conta e cronometra; a cifra é a do produto. */
function medirCifra(keys: TenantKeys) {
  const cipher = keys.cipher.bind(keys);
  let active = 0,
    since = 0;
  keys.cipher = (...args) => {
    const service = cipher(...args);
    return {
      seal: (...a) => {
        atual.fechados++;
        return service.seal(...a);
      },
      open: async (...a) => {
        atual.abertos++;
        if (active++ === 0) since = performance.now();
        try {
          return await service.open(...a);
        } finally {
          if (--active === 0) atual.abrir += performance.now() - since;
        }
      },
    };
  };
  return keys;
}

export async function abrir(ambiente: Omit<Ambiente, "people">) {
  const keys = await LocalKeyProvider.fromFile(ambiente.keyPath);
  // Os mesmos tamanhos de src/bootstrap/application.ts.
  const financas = new Pool({ connectionString: ambiente.webUrl, max: 5 });
  const identidade = new Pool({ connectionString: ambiente.webUrl, max: 3 });
  for (const [pool, label] of [
    [financas, "financas"],
    [identidade, "identidade"],
  ] as const)
    pool.on("connect", (client) => {
      rotulos.set(client, label);
      if (label === "financas") conexoes.add(client as never);
    });
  const store = new EncryptedIdentityStore(
    identidade,
    new RecordEnvelope(keys),
    Buffer.from(ambiente.indexKey, "hex"),
    ambiente.installationId,
  );
  const auth = createIdentityAuth(store, { origin, secret: ambiente.secret });
  const access = new BetterAuthAccess(auth, store);
  const database = new TenantDatabase(financas, access);
  const tenantKeys = medirCifra(new TenantKeys(keys));
  const services = financialServices(access, database, tenantKeys);
  return {
    access,
    auth,
    database,
    tenantKeys,
    services,
    async close() {
      await Promise.all([financas.end(), identidade.end()]);
      tenantKeys.clear();
      keys.destroy();
    },
  };
}
export type Aberto = Awaited<ReturnType<typeof abrir>>;

// ---- dados sintéticos ----
/** Sequência repetível: duas execuções criam a mesma distribuição de dados. */
function sorteio(seed: string) {
  let state = createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
const lojas = [
  "Mercado Exemplo",
  "Padaria Modelo",
  "Farmácia Fictícia",
  "Posto Sintético",
  "Restaurante Amostra",
  "Livraria Ensaio",
  "Transporte Teste",
  "Academia Hipotética",
];
/** Movimentos por mês: 1.000 são 3 meses, 5.000 são 15 meses e 20.000 são 5 anos. */
export const porMes = 333;

export async function criarPessoa(
  aberto: Aberto,
  migrator: Pool,
  ambiente: Omit<Ambiente, "people">,
  name: string,
  size: number,
): Promise<Pessoa> {
  const keys = await LocalKeyProvider.fromFile(ambiente.keyPath);
  const provisioner = new EncryptedIdentityStore(
    migrator,
    new RecordEnvelope(keys),
    Buffer.from(ambiente.indexKey, "hex"),
    ambiente.installationId,
  );
  const email = `medicao-${randomUUID()}@synthetic.invalid`,
    password = randomBytes(24).toString("base64url");
  const created = await provisioner.provision(
    email,
    "Pessoa sintética medição",
    await hashPassword(password),
    { mustChangePassword: false },
  );
  const response = await aberto.auth.handler(
    new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify({ email, password }),
    }),
  );
  if (response.status !== 200) throw new Error("Synthetic sign-in failed");
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const { services, access } = aberto;
  const random = sorteio(name);
  const pick = <T,>(list: readonly T[]) =>
    list[Math.floor(random() * list.length)]!;
  const today = new Date();
  const months = Math.max(1, Math.round(size / porMes));
  const dayBefore = (days: number) =>
    new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10);

  const accountIds: string[] = [];
  for (const nickname of ["Conta A", "Conta B", "Conta C", "Reserva"])
    accountIds.push(
      (
        await services.accounts.create(cookie, {
          nickname: `${nickname} sintética`,
          institutionId: null,
          type: "checking",
          currency: "BRL",
          favorite: false,
        })
      ).id,
    );
  for (const id of accountIds)
    await services.balances.setReference(cookie, id, {
      version: null,
      date: dayBefore(months * 31 + 5),
      amount: "1000.00",
      note: "",
    });
  const context = await access.authorize(cookie, "ledger:write");
  const categoryIds: string[] = [],
    tagIds: string[] = [];
  await services.repositories.ledger.changeLedger(context, (state) => {
    for (let i = 0; i < 30; i++) {
      const id = randomUUID();
      categoryIds.push(id);
      state.labels.push({
        id,
        name: `Categoria ${i + 1}`,
        type: "category",
        icon: "tag" as never,
        parentId: null,
        version: 0,
      });
    }
    for (let i = 0; i < 10; i++) {
      const id = randomUUID();
      tagIds.push(id);
      state.labels.push({
        id,
        name: `Etiqueta ${i + 1}`,
        type: "tag",
        icon: "tag" as never,
        parentId: null,
        version: 0,
      });
    }
    for (const [i, matchValue] of lojas.entries())
      state.rules.push({
        id: randomUUID(),
        version: 0,
        name: `Regra ${i + 1}`,
        matchField: "any",
        matchType: "contains",
        matchValue: `${matchValue} filial 9`,
        accountId: null,
        setCategoryId: categoryIds[i]!,
        addTagIds: [],
        renameTo: null,
        active: true,
        priority: i,
      });
  });
  const cardIds: string[] = [];
  const cardContext = await access.authorize(cookie, "cards:write");
  await services.repositories.cards.change(cardContext, (state) => {
    for (const nickname of ["Cartão A", "Cartão B"]) {
      const id = randomUUID();
      cardIds.push(id);
      state.cards.push({
        id,
        version: 0,
        archived: false,
        nickname: `${nickname} sintético`,
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 20,
        dueDay: 28,
        creditLimit: "8000.00",
        payAccountId: accountIds[0]!,
        currency: "BRL",
      });
    }
    // Uma compra no cartão para cada cinco lançamentos.
    for (let i = 0; i < Math.floor(size / 5); i++) {
      const date = dayBefore(Math.floor(random() * months * 30));
      state.charges.push({
        id: randomUUID(),
        version: 0,
        cardId: pick(cardIds),
        kind: "purchase",
        date,
        description: `${pick(lojas)} ${i}`,
        merchant: pick(lojas),
        amount: (5 + random() * 400).toFixed(2),
        installments: random() < 0.1 ? 6 : 1,
        installmentNumber: null,
        firstCycle: date.slice(0, 7),
        categoryId: pick(categoryIds),
        refundOf: null,
        requestId: null,
      });
    }
  });
  for (let i = 0; i < 8; i++)
    await services.planning.createBudget(cookie, {
      name: `Orçamento ${i + 1}`,
      categoryId: categoryIds[i],
      limit: "900.00",
      startMonth: dayBefore(0).slice(0, 7),
      carryOver: "reset",
      cardBase: "consumption",
      alertPercent: 80,
    });
  for (let i = 0; i < 6; i++)
    await services.planning.createRecurrence(cookie, {
      name: `Conta mensal ${i + 1}`,
      kind: "expense",
      amount: "120.00",
      amountType: "fixed",
      unit: "month",
      interval: 1,
      startDate: dayBefore(20 - i),
      endDate: null,
      accountId: accountIds[0],
      categoryId: categoryIds[i],
      active: true,
    });

  // 40% vieram de extratos mensais; 20% têm uma ou duas revisões; 6% são transferências.
  const entries: Entry[] = [],
    requests: { id: string; entryId: string; details: EntryDetails }[] = [];
  const batches = new Map<string, ImportBatch>();
  for (let i = 0; i < size; i++) {
    const days = Math.floor((i / size) * months * 30);
    const date = dayBefore(days);
    const month = date.slice(0, 7);
    const kindDraw = random();
    const transfer = kindDraw < 0.06,
      income = !transfer && kindDraw < 0.18;
    const imported = !transfer && random() < 0.4;
    const accountId = pick(accountIds.slice(0, 3));
    const split = !transfer && !income && random() < 0.02;
    const cents = 100 + Math.floor(random() * 60_000);
    const amount = (cents / 100).toFixed(2);
    const details: EntryDetails = {
      kind: transfer ? "transfer" : income ? "income" : "expense",
      amount,
      currency: "BRL",
      accountId,
      destinationAccountId: transfer ? accountIds[3]! : null,
      date,
      destinationDate: transfer ? date : null,
      description: `${pick(lojas)} compra ${i}`,
      payee: random() < 0.5 ? pick(lojas) : "",
      notes: random() < 0.1 ? "Observação sintética de tamanho comum" : "",
      categoryId: transfer || split ? null : pick(categoryIds),
      tagIds: random() < 0.2 ? [pick(tagIds)] : [],
      status: random() < 0.98 ? "posted" : "pending",
      ...(split
        ? {
            splits: [
              {
                id: randomUUID(),
                categoryId: pick(categoryIds),
                amount: "0.50",
                note: "",
              },
              {
                id: randomUUID(),
                categoryId: pick(categoryIds),
                amount: ((cents - 50) / 100).toFixed(2),
                note: "",
              },
            ],
          }
        : {}),
    };
    const id = randomUUID();
    const recordedAt = `${date}T12:00:00.000Z`;
    const revisions = random() < 0.2 ? 2 + Math.floor(random() * 2) : 1;
    let batch: ImportBatch | undefined;
    if (imported) {
      const key = `${accountId}:${month}`;
      batch = batches.get(key);
      if (!batch) {
        batch = {
          id: randomUUID(),
          version: 0,
          target: { type: "account", id: accountId },
          format: "csv",
          fileName: `extrato-${month}.csv`,
          recordedAt,
          options: {},
          counts: { imported: 0, duplicate: 0, skipped: 0, rejected: 0 },
          rows: [],
        };
        batches.set(key, batch);
      }
    }
    const signed = income ? amount : `-${amount}`;
    const fingerprint = `line:${accountId}:${date}:${signed}:${details.description.toLowerCase()}:0`;
    if (batch) {
      batch.counts.imported++;
      batch.rows.push({
        line: batch.rows.length + 2,
        raw: [date, details.description, signed],
        date,
        amount: signed,
        description: details.description,
        payee: details.payee,
        fingerprint,
        status: "imported",
        reason: null,
        recordId: id,
      });
    } else requests.push({ id: randomUUID(), entryId: id, details });
    entries.push({
      ...details,
      id,
      tenantId: context.tenantId,
      version: 0,
      ruleId: null,
      origin: {
        type: batch ? "import" : "manual",
        recordedAt,
        original: structuredClone(details),
        ...(batch ? { batchId: batch.id, externalId: fingerprint } : {}),
      },
      history: Array.from({ length: revisions }, (_, n) => ({
        version: n + 1,
        recordedAt,
        details: structuredClone(details),
      })),
    });
  }
  const seedContext = await access.authorize(cookie, "ledger:write");
  await services.repositories.ledger.changeLedger(seedContext, (state) => {
    for (const entry of entries) state.entries.push(entry);
    for (const request of requests)
      state.requests[request.id] = {
        entryId: request.entryId,
        fingerprint: JSON.stringify(request.details),
      };
    state.imports.push(...batches.values());
  });
  keys.destroy();
  return {
    name,
    size,
    cookie,
    tenantId: created.tenantId!,
    accountIds,
    categoryIds,
  };
}
