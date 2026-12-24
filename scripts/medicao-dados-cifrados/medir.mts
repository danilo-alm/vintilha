import { spawnSync } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { loadavg, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gzipSync } from "node:zlib";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import { collectionSpecs } from "@/adapters/postgres/collection-specs";
import { PostgresDataKeys } from "@/adapters/postgres/data-keys";
import { loadRows, type RowFilter } from "@/adapters/postgres/state-store";
import { PostgresSync } from "@/adapters/postgres/sync";
import { captureCommits } from "@/adapters/postgres/committed-changes";
import { financialServices } from "@/bootstrap/financial-services";
import { RefreshMarks } from "@/modules/jobs/application/refresh-marks";
import { todayInBrazil } from "@/lib/brazil-date";
import { migrateSyntheticDatabase } from "@/adapters/postgres/migrate";
import { privateContextOf } from "./contexto.mjs";
import {
  create,
  details,
  home,
  importFile,
  movements,
  snapshot,
  write,
} from "./medir-operacoes.mjs";
import {
  ledgerStateOf,
  overviewPageOf,
  accountsOf,
} from "@/modules/sync/read-models/screens";
import { filtersSchema } from "@/modules/transactions/contracts/validation";
import { ledgerQuery } from "@/modules/transactions/read-models/query";
import {
  applyChanges,
  emptyEntityState,
  hydrate,
} from "@/modules/sync/read-models/entity-state";
import type {
  SyncSnapshot,
  SyncWriteResult,
} from "@/modules/sync/contracts/protocol";
import {
  abrir,
  criarPessoa,
  medir,
  type Aberto,
  type Ambiente,
  type Medida,
  type Pessoa,
} from "./ambiente.mjs";

const sizes = (process.env.SIZES ?? "1000,5000,20000").split(",").map(Number);
const repeats = Number(process.env.REPEATS ?? 5);
const results: Record<string, unknown>[] = [];
const gc = () => (globalThis as { gc?: () => void }).gc?.();
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const round = (value: number) => Math.round(value * 10) / 10;
const mega = (value: number) => round(value / 1e6);

function report(name: string, size: number, samples: Medida[], extra = {}) {
  const row: Record<string, unknown> = { cenario: name, lancamentos: size };
  for (const key of Object.keys(samples[0]!) as (keyof Medida)[])
    row[key] = round(median(samples.map((item) => item[key])));
  row.minimo = round(Math.min(...samples.map((s) => s.total)));
  row.maximo = round(Math.max(...samples.map((s) => s.total)));
  row.amostras = samples.length;
  Object.assign(row, extra);
  results.push(row);
  row.carga = round(loadavg()[0]!);
  console.log(JSON.stringify(row));
}
function note(name: string, size: number, values: Record<string, unknown>) {
  const row = { cenario: name, lancamentos: size, ...values };
  results.push(row);
  console.log(JSON.stringify(row));
}
async function repeat(
  name: string,
  size: number,
  operation: () => Promise<unknown>,
  options: {
    times?: number;
    before?: () => Promise<void>;
    extra?: () => object;
  } = {},
) {
  const samples: Medida[] = [];
  // A primeira execução aquece código e chave; não entra na mediana.
  for (let i = 0; i <= (options.times ?? repeats); i++) {
    await options.before?.();
    gc();
    const { medida } = await medir(operation);
    if (i > 0) samples.push(medida);
  }
  report(name, size, samples, options.extra?.() ?? {});
}

async function measureReads(app: Aberto, person: Pessoa) {
  const { size } = person;
  for (const [name, collections] of [
    ["abrir Lançamentos", movements],
    ["abrir Início", home],
  ] as const) {
    let text = "";
    await repeat(
      name,
      size,
      async () => {
        text = await snapshot(app, person, [...collections]);
      },
      {
        extra: () => {
          const start = performance.now();
          const zipped = gzipSync(text);
          return {
            respostaMB: mega(text.length),
            gzipMB: mega(zipped.length),
            gzipMs: round(performance.now() - start),
          };
        },
      },
    );
  }
  await repeat("API: movimentos de um mês", size, () =>
    app.services.ledger.query(person.cookie, {
      from: new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10),
      to: new Date().toISOString().slice(0, 10),
    }),
  );
}

async function measureWrites(app: Aberto, person: Pessoa) {
  const { size, cookie } = person;
  let bytes = 0;
  await repeat(
    "criar lançamento",
    size,
    async () => {
      bytes = (await create(app, person)).body.length;
    },
    { extra: () => ({ respostaKB: round(bytes / 1000) }) },
  );
  let entry = (await create(app, person)).result;
  await repeat("editar lançamento", size, async () => {
    entry = (
      await write(app, person, () =>
        app.services.ledger.update(cookie, entry.id, {
          version: entry.version,
          details: { ...details(person), notes: randomUUID() },
        }),
      )
    ).result;
  });
  let target = entry;
  await repeat(
    "excluir lançamento",
    size,
    () =>
      write(app, person, () =>
        app.services.ledger.remove(cookie, target.id, {
          version: target.version,
        }),
      ),
    {
      before: async () => {
        target = (await create(app, person)).result;
      },
    },
  );
  await repeat("salvar regra (não toca lançamentos)", size, () =>
    write(app, person, () =>
      app.services.ledger.saveRule(cookie, {
        name: `Regra ${randomUUID()}`,
        matchField: "any",
        matchType: "contains",
        matchValue: "nunca casa",
        accountId: null,
        setCategoryId: person.categoryIds[0],
        addTagIds: [],
        renameTo: null,
        active: false,
        priority: 90,
      }),
    ),
  );
}

/** Mesma carga inteira, comparação mais barata: quanto se ganha sem mudar o desenho. */
async function measureParts(app: Aberto, person: Pessoa) {
  const { size } = person;
  const context = await app.access.authorize(person.cookie, "ledger:read");
  const spec = collectionSpecs["ledger.entries"];
  const load = (options?: RowFilter) =>
    app.database.run(context, "ledger:read", (tx) =>
      loadRows(
        tx,
        app.tenantKeys.cipher(
          context.tenantId,
          new PostgresDataKeys(tx, context.tenantId),
        ),
        context,
        spec,
        options,
      ),
    );
  const rows = await load();
  const stringify = (value: unknown) =>
    JSON.stringify(value, (_, v: unknown) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(
            Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)),
          )
        : v,
    );
  const time = (operation: () => unknown) => {
    const samples: number[] = [];
    for (let i = 0; i <= 5; i++) {
      gc();
      const start = performance.now();
      operation();
      if (i) samples.push(performance.now() - start);
    }
    return round(median(samples));
  };
  const copy = structuredClone(rows);
  // O que o produto faz hoje para saber o que mudou, por registro: dois clones e dois textos.
  const today = time(() => {
    for (const [i, row] of rows.entries())
      if (
        stringify(structuredClone(row)) !== stringify(structuredClone(copy[i]))
      )
        throw new Error();
  });
  const cheaper = time(() => {
    for (const [i, row] of rows.entries())
      if (!isDeepStrictEqual(row, copy[i])) throw new Error();
  });
  const key = randomBytes(32);
  const seal = (values: string[]) =>
    values.map((value) => {
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, nonce);
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      return { nonce, data, tag: cipher.getAuthTag() };
    });
  const open = (sealed: ReturnType<typeof seal>) => {
    for (const { nonce, data, tag } of sealed) {
      const decipher = createDecipheriv("aes-256-gcm", key, nonce);
      decipher.setAuthTag(tag);
      JSON.parse(
        Buffer.concat([decipher.update(data), decipher.final()]).toString(),
      );
    }
  };
  const secretOf = (row: Record<string, unknown>, skip: string[] = []) =>
    Object.fromEntries(
      spec.secret
        .filter((name) => name in row && !skip.includes(name))
        .map((name) => [name, row[name]]),
    );
  const secrets = rows.map((row) =>
    JSON.stringify(secretOf(row as unknown as Record<string, unknown>)),
  );
  const lean = rows.map((row) =>
    JSON.stringify(
      secretOf(row as unknown as Record<string, unknown>, ["history"]),
    ),
  );
  const months = new Map<string, unknown[]>();
  for (const row of rows as unknown as Record<string, unknown>[]) {
    const month = String(row.date).slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), secretOf(row)]);
  }
  const blocks = [...months.values()].map((list) => JSON.stringify(list));
  const [a, b, c] = [seal(secrets), seal(lean), seal(blocks)];
  const withoutHistory = JSON.stringify(
    rows.map((row) => ({ ...row, history: undefined })),
  );
  note("partes do custo", size, {
    compararHoje: today,
    compararBarato: cheaper,
    clonarTudo: time(() => structuredClone(rows)),
    aesPorRegistro: time(() => open(a)),
    aesSemHistorico: time(() => open(b)),
    aesPorMes: time(() => open(c)),
    segredoMB: mega(secrets.reduce((n, s) => n + s.length, 0)),
    segredoSemHistoricoMB: mega(lean.reduce((n, s) => n + s.length, 0)),
    jsonMB: mega(JSON.stringify(rows).length),
    jsonSemHistoricoMB: mega(withoutHistory.length),
    gzipSemHistoricoMB: mega(gzipSync(withoutHistory).length),
    linhas: rows.length,
  });
  const from = new Date(Date.now() - 90 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  let read = 0;
  await repeat(
    "ler só 90 dias de lançamentos",
    size,
    async () => {
      read = (await load({ range: { from } })).length;
    },
    { extra: () => ({ registros: read }) },
  );
  gc();
  const before = process.memoryUsage().heapUsed;
  const held = await load();
  gc();
  note("memória de um cache decifrado", size, {
    heapMB: round((process.memoryUsage().heapUsed - before) / 1e6),
    registros: held.length,
  });
}

async function measureClient(app: Aberto, person: Pessoa) {
  const { size } = person;
  const text = await snapshot(app, person, home);
  const samples: Record<string, number[]> = {};
  const time = <T,>(name: string, operation: () => T) => {
    gc();
    const start = performance.now();
    const out = operation();
    (samples[name] ??= []).push(performance.now() - start);
    return out;
  };
  const one = (await create(app, person)).sync as SyncWriteResult;
  const today = new Date().toISOString().slice(0, 10);
  const from = `${today.slice(0, 7)}-01`;
  for (let i = 0; i < 4; i++) {
    const parsed = time("lerJson", () => JSON.parse(text) as SyncSnapshot);
    const state = time("guardar", () => hydrate(emptyEntityState(), parsed));
    time("calcularInicio", () => overviewPageOf(state, "", today));
    const ledger = ledgerStateOf(state),
      accounts = accountsOf(state);
    time("calcularLancamentosDoMes", () =>
      ledgerQuery(ledger, accounts, filtersSchema.parse({ from, to: today })),
    );
    time("calcularLancamentosTodos", () =>
      ledgerQuery(ledger, accounts, filtersSchema.parse({})),
    );
    time("aplicarUmaMudanca", () => applyChanges(state, one.changes));
    const many = [...state.collections["ledger.entries"]!.values()]
      .slice(0, 1000)
      .map((entity) => ({
        collection: "ledger.entries" as const,
        id: entity.id,
        version: entity.version + 1,
        op: "upsert" as const,
        entity: { ...entity, version: entity.version + 1 },
      }));
    time(`aplicar${many.length}Mudancas`, () => applyChanges(state, many));
  }
  note("cálculo da tela (Node, sem navegador)", size, {
    ...Object.fromEntries(
      Object.entries(samples).map(([name, values]) => [
        name,
        round(median(values.slice(1))),
      ]),
    ),
  });
}

async function measureImports(app: Aberto, person: Pessoa) {
  const { size } = person;
  for (const lines of [100, 1000])
    await repeat(
      `importar arquivo de ${lines} linhas`,
      size,
      () => importFile(app, person, lines),
      { times: 2 },
    );
}

/** Como o consumidor do worker: serviços novos por execução e marca da última mudança. */
async function measureWorker(app: Aberto, person: Pessoa) {
  const marks = new RefreshMarks({
    now: Date.now,
    today: () => todayInBrazil(),
  });
  const run = (marked: RefreshMarks) =>
    marked.run(
      person.tenantId,
      async () => {
        const capability = "notifications:read";
        return new PostgresSync(app.database, app.tenantKeys).position({
          context: await app.access.authorize(person.cookie, capability),
          capability,
        });
      },
      async () => {
        const { committed } = await captureCommits(() =>
          financialServices(
            app.access,
            app.database,
            app.tenantKeys,
            undefined,
            {
              reads: "once",
            },
          ).notifications.refresh(person.cookie),
        );
        return { cursor: committed.cursor, changes: committed.changes.length };
      },
    );
  await repeat(
    "worker: atualizar avisos",
    person.size,
    () =>
      run(new RefreshMarks({ now: Date.now, today: () => todayInBrazil() })),
    { times: 2 },
  );
  await run(marks);
  await repeat("worker: nada mudou", person.size, () => run(marks));
}

/** Tempo de cada pedido quando chegam juntos, e quanto o processo ficou parado. */
async function together(
  name: string,
  size: number,
  operations: (() => Promise<unknown>)[],
) {
  const rounds: {
    all: number;
    each: number[];
    blocked: number;
    failed: number;
  }[] = [];
  for (let i = 0; i < 4; i++) {
    gc();
    const delay = monitorEventLoopDelay({ resolution: 5 });
    delay.enable();
    const start = performance.now();
    let failed = 0;
    const each = await Promise.all(
      operations.map(async (operation) => {
        await operation().catch(() => failed++);
        return performance.now() - start;
      }),
    );
    delay.disable();
    rounds.push({
      all: performance.now() - start,
      each,
      blocked: delay.max / 1e6,
      failed,
    });
  }
  const kept = rounds.slice(1);
  note(name, size, {
    pedidos: operations.length,
    primeiroPronto: round(median(kept.map((r) => Math.min(...r.each)))),
    ultimoPronto: round(median(kept.map((r) => r.all))),
    maiorParadaDoProcesso: round(median(kept.map((r) => r.blocked))),
    falhas: rounds.reduce((sum, r) => sum + r.failed, 0),
  });
}

/** Custos fixos e alternativas de gravação em lote, sem deixar dado gravado. */
async function measureFixed(app: Aberto, person: Pessoa) {
  const { size, cookie } = person;
  await repeat("uma verificação de sessão", size, () =>
    app.access.authorize(cookie, "ledger:read"),
  );
  const context = await app.access.authorize(cookie, "ledger:write");
  for (const mode of ["uma por vez", "em um comando"] as const) {
    let spent = 0;
    await app.database
      .run(context, "ledger:write", async (tx) => {
        const rows = Array.from({ length: 1000 }, () => ({
          id: randomUUID(),
          data: { date: "2026-01-01", accountId: person.accountIds[0] },
          secret: randomBytes(700).toString("base64"),
        }));
        const start = performance.now();
        if (mode === "uma por vez")
          for (const row of rows)
            await tx.execute(
              sql`INSERT INTO vintilha.ledger_entries (tenant_id, id, version, data, secret, account_id) VALUES (${context.tenantId}::uuid, ${row.id}::uuid, 1, ${JSON.stringify(row.data)}::jsonb, ${row.secret}, ${person.accountIds[0]}::uuid)`,
            );
        else
          await tx.execute(
            sql`INSERT INTO vintilha.ledger_entries (tenant_id, id, version, data, secret, account_id) SELECT ${context.tenantId}::uuid, r.id, 1, r.data, r.secret, ${person.accountIds[0]}::uuid FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(id uuid, data jsonb, secret text)`,
          );
        spent = performance.now() - start;
        throw new Error("desfaz");
      })
      .catch(() => undefined);
    note(`gravar 1.000 linhas ${mode}`, size, { total: round(spent) });
  }
}

// ---- processo principal ----
const url = process.env.MEDICAO_DATABASE_URL;
const child = process.env.MEDICAO_FILHO;
if (child) {
  await privateContextOf(child);
} else {
  if (
    !url ||
    new URL(url).hostname !== "127.0.0.1" ||
    new URL(url).pathname !== "/vintilha_synthetic"
  )
    throw new Error("Use scripts/medicao-dados-cifrados/run.mjs");
  const directory = await mkdtemp(join(tmpdir(), "vintilha-medicao-"));
  const admin = new Pool({ connectionString: url, max: 1 });
  const urls: Record<string, string> = {};
  try {
    for (const name of [
      "vintilha_migrator",
      "vintilha_web",
      "vintilha_worker",
    ]) {
      const password = randomBytes(32).toString("hex");
      const { rows } = await admin.query(
        "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text, $2::text) AS ddl",
        [name, password],
      );
      await admin.query(rows[0].ddl);
      const target = new URL(url);
      target.username = name;
      target.password = password;
      urls[name] = target.toString();
    }
    await admin.query(
      "REVOKE ALL ON DATABASE vintilha_synthetic FROM PUBLIC; GRANT CONNECT ON DATABASE vintilha_synthetic TO vintilha_migrator, vintilha_web, vintilha_worker; GRANT CREATE ON DATABASE vintilha_synthetic TO vintilha_migrator; REVOKE ALL ON SCHEMA public FROM PUBLIC",
    );
    await migrateSyntheticDatabase(
      {
        DATABASE_MIGRATIONS_URL: urls.vintilha_migrator,
        VINTILHA_SYNTHETIC_DATABASE: "true",
        NODE_ENV: "test",
      },
      resolve("migrations"),
    );
    const keyPath = join(directory, "key");
    await writeFile(keyPath, randomBytes(32), { mode: 0o600 });
    const base = {
      webUrl: urls.vintilha_web!,
      keyPath,
      indexKey: randomBytes(32).toString("hex"),
      installationId: randomUUID(),
      secret: randomBytes(32).toString("hex"),
    };
    const migrator = new Pool({
      connectionString: urls.vintilha_migrator,
      max: 1,
    });
    const app = await abrir(base);
    const people: Pessoa[] = [];
    for (const size of sizes) {
      const start = performance.now();
      people.push(
        await criarPessoa(
          app,
          migrator,
          base,
          `pessoa-${size}`,
          // Folga para as gravações da própria medição caberem no teto de 20.000.
          Math.min(size, 19_900),
        ),
      );
      console.log(
        `# pessoa com ${size} lançamentos criada em ${round(performance.now() - start)} ms`,
      );
    }
    // Outras pessoas de tamanho médio, para os pedidos ao mesmo tempo.
    const middle = sizes[Math.min(1, sizes.length - 1)]!;
    const others: Pessoa[] = [];
    for (let i = 0; i < 5; i++)
      others.push(await criarPessoa(app, migrator, base, `outra-${i}`, middle));
    await admin.query("VACUUM ANALYZE");

    await measureFixed(app, people[0]!);
    for (const person of people) {
      const explain = await admin.query(
        `EXPLAIN (ANALYZE, FORMAT JSON) SELECT id::text, version, data, secret, account_id::text FROM vintilha.ledger_entries WHERE tenant_id = '${person.tenantId}' AND data->>'deletedAt' IS NULL`,
      );
      note("execução dentro do PostgreSQL", person.size, {
        total: round(explain.rows[0]["QUERY PLAN"][0]["Execution Time"]),
      });
      await measureReads(app, person);
      await measureParts(app, person);
      await measureWrites(app, person);
      await measureClient(app, person);
      await measureWorker(app, person);
    }
    for (const person of people) {
      await together(
        "5 lançamentos novos da mesma pessoa ao mesmo tempo",
        person.size,
        Array.from({ length: 5 }, (_, i) => () => create(app, person, i)),
      );
    }
    await together(
      "5 pessoas gravando ao mesmo tempo",
      middle,
      others.map((person) => () => create(app, person)),
    );
    await together(
      "5 pessoas abrindo o Início ao mesmo tempo",
      middle,
      others.map((person) => () => snapshot(app, person, home)),
    );
    await together(
      "20 verificações de sessão de 5 pessoas ao mesmo tempo",
      middle,
      Array.from(
        { length: 20 },
        (_, i) => () =>
          app.access.authorize(
            others[i % others.length]!.cookie,
            "ledger:read",
          ),
      ),
    );
    const plan = await admin.query(
      "SELECT pg_size_pretty(pg_total_relation_size('vintilha.ledger_entries')) AS total, (SELECT count(*) FROM vintilha.ledger_entries) AS linhas",
    );
    note("tamanho da tabela", 0, plan.rows[0]);

    // Memória: um processo novo para cada caso, medida pelo pico de RSS do sistema.
    const ambiente: Ambiente = { ...base, people: [...people, ...others] };
    const path = join(directory, "ambiente.json");
    await writeFile(path, JSON.stringify(ambiente), { mode: 0o600 });
    for (const [index, person] of people.entries())
      for (const scenario of ["base", "inicio", "criar", "criar5"]) {
        const out = spawnSync(
          process.execPath,
          ["--import", "tsx", "scripts/medicao-dados-cifrados/medir.mts"],
          {
            encoding: "utf8",
            env: {
              ...process.env,
              MEDICAO_FILHO: `${path}|${index}|${scenario}`,
            },
          },
        );
        if (out.status !== 0) {
          console.log(
            `# memória ${scenario} falhou: ${out.stderr.slice(-400)}`,
          );
          continue;
        }
        note(
          `memória: ${scenario}`,
          person.size,
          JSON.parse(out.stdout.trim().split("\n").at(-1)!),
        );
      }

    // Importações por último: aumentam o histórico da pessoa.
    for (const person of people)
      // Com 20.000 o teto recusa o arquivo.
      if (person.size <= 10_000) await measureImports(app, person);
    const small = people[0]!;
    for (const lines of [2000, 3000, 5000])
      try {
        const { medida } = await medir(() => importFile(app, small, lines));
        note(`arquivo grande: ${lines} linhas`, small.size, {
          ok: true,
          total: round(medida.total),
          consultas: medida.consultas,
        });
      } catch (error) {
        note(`arquivo grande: ${lines} linhas`, small.size, {
          ok: false,
          erro: String((error as Error).message),
        });
      }
    await app.close();
    await migrator.end();
    if (process.env.OUT)
      await writeFile(process.env.OUT, JSON.stringify(results, null, 2));
  } finally {
    await admin.end();
    await rm(directory, { recursive: true, force: true });
  }
}
