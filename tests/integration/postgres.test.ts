import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PgBoss } from "pg-boss";
import { startWorker } from "@/bootstrap/worker";
import { emailDelivery, emailRequests } from "@/bootstrap/email";
import { BrevoEmailConnector } from "@/adapters/connectors/brevo-email";
import { readEmailPanel } from "@/adapters/email/panel";
import { PostgresEmailOperations } from "@/adapters/email/operations";
import { PostgresEmailOutbox } from "@/adapters/email/outbox";
import { financialServices } from "@/bootstrap/financial-services";
import { notificationRefresh } from "@/bootstrap/notification-refresh";
import { RefreshMarks } from "@/modules/jobs/application/refresh-marks";
import { objectStorageApplication } from "@/bootstrap/storage";
import { WorkerAccess, type TaskType } from "@/modules/jobs/application/access";
import { PostgresWorkerEligibility } from "@/adapters/jobs/authorization";
import {
  PostgresReportFiles,
  purgeExpiredReportObjects,
} from "@/adapters/postgres/report-files";
import {
  ReportFiles,
  reportFileKey,
} from "@/modules/reports/application/files";
import { ChromiumPdfRenderer } from "@/adapters/pdf/chromium";
import { formatWorkerPdf } from "@/adapters/pdf/report-document";
import { workerInstanceHealthy } from "@/adapters/jobs/probe";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  ApplicationFailure,
  type AccessContext,
  type AccountCapability,
} from "@/modules/access/application/access";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { LocalKeyProvider } from "@/adapters/crypto/local-key-provider";
import { RecordEnvelope } from "@/adapters/crypto/envelope";
import { TenantKeys } from "@/adapters/crypto/tenant-keys";
import { PostgresDataKeys } from "@/adapters/postgres/data-keys";
import type {
  KeyProvider,
  TenantKeyService,
} from "@/modules/protection/application/encryption";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import { PostgresAccounts } from "@/adapters/postgres/accounts";
import {
  migrateProductionDatabase,
  migrateSyntheticDatabase,
} from "@/adapters/postgres/migrate";
import { Accounts } from "@/modules/accounts/application/accounts";
import { PostgresLedger } from "@/adapters/postgres/ledger";
import { PostgresStateStore } from "@/adapters/postgres/state-store";
import { syncTables } from "@/adapters/postgres/sync-collections";
import { PostgresSync } from "@/adapters/postgres/sync";
import { captureCommits } from "@/adapters/postgres/committed-changes";
import { nextEntityId, withClientIds } from "@/adapters/postgres/client-ids";
import { Sync } from "@/modules/sync/application/sync";
import { setBalanceReference } from "@/modules/balances/commands/set-reference";
import { editAccount } from "@/modules/accounts/commands/accounts";
import type { AccountRecord } from "@/modules/accounts/domain/account";
import {
  toBalanceReference,
  type BalanceReference,
  type BalancesState,
} from "@/modules/balances/domain/balance";
import { balanceSummaries } from "@/modules/balances/read-models/balances";
import {
  entryCapacity,
  updateEntry,
} from "@/modules/transactions/commands/ledger";
import {
  emptyLedgerState,
  entryFromRecord,
  entryToRecord,
  type Entry,
  type EntryDetails,
  type EntryRecord,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import { ledgerQuery } from "@/modules/transactions/read-models/query";
import { filtersSchema } from "@/modules/transactions/contracts/validation";
import { addCharge } from "@/modules/cards/commands/cards";
import { changeGoal } from "@/modules/planning/commands/planning";
import { addOperation } from "@/modules/investments/commands/investments";
import type { InvestmentsState } from "@/modules/investments/domain/state";
import { portfolioView } from "@/modules/investments/read-models/investments";
import { investmentsFromStored } from "@/modules/investments/domain/state";
import { openSharing } from "@/modules/sharing/domain/sharing";
import { syncCollections } from "@/modules/sync/contracts/collections";
import type { PlanningState } from "@/modules/planning/domain/state";
import {
  budgetsView,
  goalsView,
} from "@/modules/planning/read-models/planning";
import type { CardsState } from "@/modules/cards/domain/card";
import {
  cardPayments,
  cardsCollection,
} from "@/modules/cards/read-models/cards";
import { isSyncCollection } from "@/modules/sync/contracts/collections";
import type { SharedExpense } from "@/modules/sharing/domain/sharing";
import { PostgresBalances } from "@/adapters/postgres/balances";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Balances } from "@/modules/balances/application/balances";
import { PostgresCards } from "@/adapters/postgres/cards";
import { PostgresPlanning } from "@/adapters/postgres/planning";
import { PostgresInvestments } from "@/adapters/postgres/investments";
import { PostgresMarketArchive } from "@/adapters/postgres/market-archive";
import {
  noMarketCache,
  RedisMarketCache,
} from "@/adapters/market-data/redis-cache";
import { RedisLimitStore } from "@/adapters/limits/stores";
import { Registration } from "@/modules/access/application/registration";
import { MarketData } from "@/modules/market-data/application/market-data";
import { Cards } from "@/modules/cards/application/cards";
import { payOccurrence } from "@/modules/planning/commands/pay-occurrence";
import { Planning } from "@/modules/planning/application/planning";
import { Investments } from "@/modules/investments/application/investments";
import type { AccountDetails } from "@/modules/accounts/domain/account";
import { hashPassword } from "better-auth/crypto";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";
import { createIdentityAuth } from "@/adapters/identity/better-auth";
import { BetterAuthAccess } from "@/adapters/identity/access";
import { withRequestSession } from "@/adapters/identity/request-session";
import { Administration } from "@/modules/administration/application/administration";
import { PostgresAdministration } from "@/adapters/identity/administration";
import { Reconciliations } from "@/modules/reconciliation/application/reconciliations";
import { Imports } from "@/modules/imports/application/imports";
import { Review } from "@/modules/review/application/review";
import { Sharing } from "@/modules/sharing/application/sharing";
import { Notifications } from "@/modules/notifications/application/notifications";
import { Reports } from "@/modules/reports/application/reports";
import { Attachments } from "@/modules/attachments/application/attachments";
import { ApiTokens } from "@/modules/api-tokens/application/tokens";
import { FullExport } from "@/modules/portability/full-export";
import {
  S3ObjectStorage,
  TenantObjectCipher,
} from "@/adapters/storage/object-storage";
import {
  PostgresNotifications,
  PostgresReports,
  PostgresSharing,
} from "@/adapters/postgres/extended";
import {
  opaqueTokens,
  PostgresTokens,
  TokenVerifier,
} from "@/adapters/identity/api-tokens";

const adminUrl = process.env.VINTILHA_TEST_DATABASE_URL;
if (
  !adminUrl ||
  new URL(adminUrl).hostname !== "127.0.0.1" ||
  new URL(adminUrl).pathname !== "/vintilha_synthetic"
)
  throw new Error(
    "Use npm run test:integration with its isolated synthetic database",
  );
const admin = new Pool({ connectionString: adminUrl, max: 1 });
const workspace = new SyntheticWorkspace();
const a = workspace.start().token,
  b = workspace.start().token;
const details: AccountDetails = {
  nickname: "Identidade sintética protegida",
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
};
let pool: Pool,
  workerUrl: string,
  webUrl: string,
  workerPool: Pool,
  migratorUrl: string,
  keys: LocalKeyProvider,
  directory: string;
let db: TenantDatabase, repository: PostgresAccounts, accounts: Accounts;
let identityPool: Pool, migratorPool: Pool;
const env = () => ({
  DATABASE_MIGRATIONS_URL: migratorUrl,
  VINTILHA_SYNTHETIC_DATABASE: "true",
  NODE_ENV: "test",
});
const pools: Pool[] = [];
async function workerPerson() {
  const indexKey = randomBytes(32),
    installationId = randomUUID();
  const encryption = new RecordEnvelope(keys);
  const provisioner = new EncryptedIdentityStore(
    migratorPool,
    encryption,
    indexKey,
    installationId,
  );
  const email = `worker-${randomUUID()}@synthetic.invalid`,
    password = "Worker synthetic password 2026!";
  const result = await provisioner.provision(
    email,
    "Pessoa sintética worker",
    await hashPassword(password),
    { mustChangePassword: false },
  );
  const store = new EncryptedIdentityStore(
    identityPool,
    encryption,
    indexKey,
    installationId,
  );
  const origin = "http://127.0.0.1:3196";
  const auth = createIdentityAuth(store, {
    origin,
    secret: randomBytes(32).toString("hex"),
  });
  const response = await auth.handler(
    new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify({ email, password }),
    }),
  );
  expect(response.status).toBe(200);
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const access = new BetterAuthAccess(auth, store);
  const database = new TenantDatabase(pool, access);
  return {
    email,
    store,
    owner: { tenantId: result.tenantId!, actorId: result.userId },
    cookie,
    access,
    database,
    services: financialServices(access, database, new TenantKeys(keys)),
  };
}
/** Fixture-only: the product itself can never remove the administrator's row. */
async function removeAdministratorRow(userId: string) {
  await migratorPool.query(
    "ALTER TABLE vintilha_identity.access_accounts DISABLE TRIGGER protect_administrator",
  );
  try {
    await migratorPool.query(
      "DELETE FROM vintilha_identity.access_accounts WHERE user_id=$1",
      [userId],
    );
  } finally {
    await migratorPool.query(
      "ALTER TABLE vintilha_identity.access_accounts ENABLE TRIGGER protect_administrator",
    );
  }
}

beforeAll(async () => {
  for (const name of ["vintilha_migrator", "vintilha_web", "vintilha_worker"]) {
    const password = randomBytes(32).toString("hex");
    const { rows } = await admin.query(
      "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text, $2::text) AS ddl",
      [name, password],
    );
    await admin.query(rows[0].ddl);
    const url = new URL(adminUrl!);
    url.username = name;
    url.password = password;
    if (name === "vintilha_migrator") {
      migratorUrl = url.toString();
      migratorPool = new Pool({ connectionString: migratorUrl, max: 1 });
      pools.push(migratorPool);
    } else {
      const runtimePool = new Pool({
        connectionString: url.toString(),
        max: 1,
      });
      pools.push(runtimePool);
      if (name === "vintilha_web") {
        webUrl = url.toString();
        pool = runtimePool;
        identityPool = new Pool({ connectionString: url.toString(), max: 1 });
        pools.push(identityPool);
      } else {
        workerPool = runtimePool;
        workerUrl = url.toString();
      }
    }
  }
  await admin.query(
    "REVOKE ALL ON DATABASE vintilha_synthetic FROM PUBLIC; GRANT CONNECT ON DATABASE vintilha_synthetic TO vintilha_migrator, vintilha_web, vintilha_worker; GRANT CREATE ON DATABASE vintilha_synthetic TO vintilha_migrator; REVOKE ALL ON SCHEMA public FROM PUBLIC",
  );
  await migrateSyntheticDatabase(env(), resolve("migrations"));
  for (const token of [a, b]) {
    const context = await workspace.authorize(token, "accounts:read");
    await admin.query(
      "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
      [context.tenantId, context.actorId],
    );
  }
  directory = await mkdtemp(join(tmpdir(), "vintilha-pg-"));
  const path = join(directory, "key");
  await writeFile(path, randomBytes(32), { mode: 0o600 });
  keys = await LocalKeyProvider.fromFile(path);
  db = new TenantDatabase(pool, workspace);
  repository = new PostgresAccounts(db);
  accounts = new Accounts(workspace, repository);
});
afterAll(async () => {
  keys?.destroy();
  await Promise.all([...pools, admin].map((item) => item.end()));
  if (directory) await rm(directory, { recursive: true, force: true });
});

describe("real PostgreSQL, encrypted account adapter and execution roles", () => {
  it("repairs the initial administration schema without the authorization epoch", async () => {
    const client = await migratorPool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "ALTER TABLE vintilha_identity.access_accounts DROP COLUMN auth_valid_after",
      );
      await client.query("DROP INDEX vintilha_identity.identity_owner_model");
      const repair = await readFile(
        resolve("migrations/0010_auth_authorization_epoch.sql"),
        "utf8",
      );
      await client.query(repair);
      await client.query(repair);
      const result = await client.query(
        "SELECT auth_valid_after FROM vintilha_identity.access_accounts LIMIT 0",
      );
      expect(result.fields[0]?.dataTypeID).toBe(20);
      const privilege = await client.query(
        "SELECT has_column_privilege('vintilha_web', 'vintilha_identity.access_accounts', 'auth_valid_after', 'UPDATE') AS allowed",
      );
      expect(privilege.rows[0].allowed).toBe(true);
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });
  it("runs explicit production migrations repeatedly with a dedicated safe role only", async () => {
    const production = {
      NODE_ENV: "production",
      DATABASE_MIGRATIONS_URL: migratorUrl,
    };
    for (let attempt = 0; attempt < 2; attempt++)
      await migrateProductionDatabase(production, resolve("migrations"));
    const { rows } = await migratorPool.query(
      "SELECT count(*)::int AS count FROM vintilha_migrations.__drizzle_migrations",
    );
    expect(rows[0].count).toBe(22);
    for (const connectionString of [webUrl, workerUrl]) {
      await expect(
        migrateProductionDatabase(
          { ...production, DATABASE_MIGRATIONS_URL: connectionString },
          resolve("migrations"),
        ),
      ).rejects.toThrow("Database migration failed");
    }
    await expect(
      migrateProductionDatabase(
        { NODE_ENV: "production", DATABASE_URL: migratorUrl },
        resolve("migrations"),
      ),
    ).rejects.toThrow("DATABASE_MIGRATIONS_URL");
  });
  it("applies the versioned migration repeatedly without recreating data", async () => {
    await migrateSyntheticDatabase(env(), resolve("migrations"));
    const { rows } = await admin.query(
      "SELECT count(*)::int AS count FROM vintilha_migrations.__drizzle_migrations",
    );
    expect(rows[0].count).toBe(22);
    const epoch = await identityPool.query(
      "SELECT auth_valid_after FROM vintilha_identity.access_accounts LIMIT 0",
    );
    expect(epoch.fields[0]?.dataTypeID).toBe(20); // PostgreSQL bigint
    const privilege = await identityPool.query(
      "SELECT has_column_privilege(current_user, 'vintilha_identity.access_accounts', 'auth_valid_after', 'UPDATE') AS allowed",
    );
    expect(privilege.rows[0].allowed).toBe(true);
    await expect(
      migrateSyntheticDatabase(
        { DATABASE_URL: migratorUrl, VINTILHA_SYNTHETIC_DATABASE: "true" },
        resolve("migrations"),
      ),
    ).rejects.toThrow("DATABASE_MIGRATIONS_URL");
    await expect(
      migrateSyntheticDatabase(
        { ...env(), NODE_ENV: "production" },
        resolve("migrations"),
      ),
    ).rejects.toThrow("NODE_ENV");
  });
  it("signs in and keeps private data in production with the key in a file", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const { cookie, services } = await workerPerson();
      const account = await services.accounts.create(
        cookie,
        details,
        randomUUID(),
      );
      expect(await services.accounts.get(cookie, account.id)).toEqual(account);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("persists readable accounts across adapter recreation, with exclusive ownership", async () => {
    const account = await accounts.create(a, details, randomUUID());
    const reopened = new Accounts(
      workspace,
      new PostgresAccounts(new TenantDatabase(pool, workspace)),
    );
    expect(await reopened.get(a, account.id)).toEqual(account);
    await expect(reopened.get(b, account.id)).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      reopened.update(b, account.id, 1, {
        ...details,
        nickname: "cross-tenant",
      }),
    ).rejects.toMatchObject({ code: "notFound" });
    const raw = await admin.query(
      "SELECT row_to_json(a)::text AS row FROM vintilha.accounts a WHERE id = $1",
      [account.id],
    );
    // Account identification is not financial data: it stays readable and queryable.
    expect(raw.rows[0].row).toContain(details.nickname);
    expect(raw.rows[0].row).toContain('"currency"');
    const ac = await workspace.authorize(a, "accounts:read");
    const bc = await workspace.authorize(b, "accounts:read");
    await expect(
      admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [randomUUID(), ac.actorId],
      ),
    ).rejects.toMatchObject({ code: "23505" });
    const forged = { ...ac, actorId: bc.actorId };
    await expect(repository.list(forged)).rejects.toMatchObject({
      code: "forbidden",
    });
    const untrustedVerifier = { verify: async () => {} };
    await expect(
      new PostgresAccounts(new TenantDatabase(pool, untrustedVerifier)).list(
        forged,
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
  it("serializes concurrent retries and preserves subsequent corrections", async () => {
    const requestId = randomUUID();
    const [first, repeat] = await Promise.all([
      accounts.create(a, details, requestId),
      accounts.create(a, details, requestId),
    ]);
    expect(first.id).toBe(repeat.id);
    const revised = await accounts.update(a, first.id, 1, {
      ...details,
      nickname: "Correção sintética preservada",
      favorite: true,
    });
    expect(await accounts.create(a, details, requestId)).toEqual(revised);
    await expect(
      accounts.create(a, { ...details, nickname: "divergente" }, requestId),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      accounts.update(a, first.id, 1, details),
    ).rejects.toMatchObject({ code: "conflict" });
    const foreign = await accounts.create(b, details, requestId);
    expect(foreign.id).not.toBe(first.id);
    const archive = await accounts.archive(a, first.id, revised.version, true);
    expect(await accounts.get(a, first.id)).toEqual(archive);
    const restore = await accounts.archive(a, first.id, archive.version, false);
    expect(restore).toMatchObject({
      archived: false,
      nickname: revised.nickname,
    });
  });
  it("enforces RLS without explicit filters for both runtime identities and no context", async () => {
    await accounts.create(b, { ...details, nickname: "Tenant B sintético" });
    for (const runtimePool of [pool, workerPool]) {
      const database = new TenantDatabase(runtimePool, workspace);
      for (const token of [a, b]) {
        const context = await workspace.authorize(token, "accounts:read");
        const rows = await database.run(
          context,
          "accounts:read",
          async (tx) =>
            (await tx.execute(sql`SELECT tenant_id FROM vintilha.accounts`))
              .rows,
        );
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every((row) => row.tenant_id === context.tenantId)).toBe(
          true,
        );
        expect(
          (await runtimePool.query("SELECT * FROM vintilha.accounts")).rows,
        ).toEqual([]);
      }
    }
  });
  it("rejects cross-tenant inserts, updates, relationships and invalid context; rollback clears pool state", async () => {
    const context = await workspace.authorize(a, "accounts:write");
    const foreign = await workspace.authorize(b, "accounts:write");
    const foreignAccount = await accounts.create(b, details);
    const connection = await pool.connect();
    try {
      await connection.query("BEGIN");
      await connection.query(
        "SELECT set_config('vintilha.tenant_id', $1, true)",
        [context.tenantId],
      );
      expect(
        (
          await connection.query(
            "UPDATE vintilha.accounts SET version = version + 1 WHERE tenant_id = $1",
            [foreign.tenantId],
          )
        ).rowCount,
      ).toBe(0);
      await expect(
        connection.query(
          "UPDATE vintilha.accounts SET tenant_id = $1 WHERE tenant_id = $2",
          [foreign.tenantId, context.tenantId],
        ),
      ).rejects.toMatchObject({ code: "42501" });
      await connection.query("ROLLBACK");
      await connection.query("BEGIN");
      await connection.query(
        "SELECT set_config('vintilha.tenant_id', $1, true)",
        [context.tenantId],
      );
      await expect(
        connection.query(
          "INSERT INTO vintilha.accounts VALUES ($1, $2, 1, '{}')",
          [foreign.tenantId, randomUUID()],
        ),
      ).rejects.toMatchObject({ code: "42501" });
      await connection.query("ROLLBACK");
      await connection.query("BEGIN");
      await connection.query(
        "SELECT set_config('vintilha.tenant_id', $1, true)",
        [context.tenantId],
      );
      await expect(
        connection.query(
          "INSERT INTO vintilha.account_requests VALUES ($1, $2, $3, '{}')",
          [context.tenantId, randomUUID(), foreignAccount.id],
        ),
      ).rejects.toMatchObject({ code: "23503" });
      await connection.query("ROLLBACK");
      expect(
        (await connection.query("SELECT * FROM vintilha.accounts")).rows,
      ).toEqual([]);
      await connection.query("BEGIN");
      await connection.query(
        "SELECT set_config('vintilha.tenant_id', 'malformed', true)",
      );
      await expect(
        connection.query("SELECT * FROM vintilha.accounts"),
      ).rejects.toMatchObject({ code: "22P02" });
      await connection.query("ROLLBACK");
      expect(
        (await connection.query("SELECT * FROM vintilha.accounts")).rows,
      ).toEqual([]);
      await expect(
        connection.query("SET ROLE vintilha_migrator"),
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        connection.query("TRUNCATE vintilha.accounts"),
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        connection.query("DELETE FROM vintilha.accounts"),
      ).rejects.toMatchObject({ code: "42501" });
    } finally {
      await connection.query("ROLLBACK");
      connection.release();
    }
  });
  it("rejects a privileged connection even with an authorized tenant context", async () => {
    const context = await workspace.authorize(a, "accounts:read");
    await expect(
      new TenantDatabase(admin, workspace).run(
        context,
        "accounts:read",
        async () => true,
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("rejects table ownership even when schema CREATE has subsequently been revoked", async () => {
    const context = await workspace.authorize(a, "accounts:read");
    await admin.query(
      "GRANT CREATE ON SCHEMA vintilha TO vintilha_web; ALTER TABLE vintilha.accounts OWNER TO vintilha_web; REVOKE CREATE ON SCHEMA vintilha FROM vintilha_web",
    );
    try {
      await expect(
        db.run(context, "accounts:read", async () => true),
      ).rejects.toMatchObject({ code: "forbidden" });
    } finally {
      await admin.query(
        "ALTER TABLE vintilha.accounts OWNER TO vintilha_migrator; GRANT SELECT, INSERT, UPDATE ON vintilha.accounts TO vintilha_web",
      );
    }
  });
  const balancesWith = (enc: TenantKeyService) =>
    new Balances(
      workspace,
      new PostgresBalances(db, enc),
      new PostgresLedger(db, new TenantKeys(keys)),
      repository,
      () => "2026-11-02T12:00:00.000Z",
    );
  const reference = {
    version: null,
    date: "2026-11-01",
    amount: "123.45",
    note: "x",
  };
  it("rolls back when keys fail, preserving the previous ciphertext and refusing empty fallback", async () => {
    const account = await accounts.create(a, details);
    const tenantKeys = new TenantKeys(keys);
    const good = balancesWith(tenantKeys);
    await good.setReference(a, account.id, reference);
    const read = async () =>
      (
        await admin.query(
          "SELECT version, secret, data::text AS data FROM vintilha.balance_references WHERE id = $1",
          [account.id],
        )
      ).rows[0];
    const before = await read();
    // Financial values are sealed; the readable date is not.
    expect(before.secret).not.toContain("123.45");
    expect(before.data).toContain("2026-11-01");
    const failing = balancesWith({
      rotate: (tenantId, registry) => tenantKeys.rotate(tenantId, registry),
      cipher: (tenantId, registry) => ({
        open: tenantKeys.cipher(tenantId, registry).open,
        seal: async () => {
          throw new Error("provider secret");
        },
      }),
    });
    await expect(
      failing.setReference(a, account.id, {
        ...reference,
        version: 1,
        amount: "999.00",
      }),
    ).rejects.toThrow("Persistence unavailable");
    expect(await read()).toEqual(before);
    expect(
      (await good.summaries(a)).find((s) => s.accountId === account.id)
        ?.reference?.amount,
    ).toBe("123.45");
    // A process without a cached DEK and without key access fails explicitly, never empty.
    const missingKeys = balancesWith(
      new TenantKeys({
        wrap: async () => {
          throw new Error();
        },
        unwrap: async () => {
          throw new Error();
        },
      }),
    );
    await expect(missingKeys.summaries(a)).rejects.toThrow(
      "Protection unavailable",
    );
  });
  it("detects ciphertext copied between tenants or record revisions", async () => {
    const first = await accounts.create(a, details),
      second = await accounts.create(b, details);
    const balances = balancesWith(new TenantKeys(keys));
    await balances.setReference(a, first.id, reference);
    await balances.setReference(b, second.id, {
      ...reference,
      amount: "999.00",
    });
    const original = (
      await admin.query(
        "SELECT secret FROM vintilha.balance_references WHERE id = $1",
        [first.id],
      )
    ).rows[0].secret;
    await admin.query(
      "UPDATE vintilha.balance_references SET secret = $1 WHERE id = $2",
      [original, second.id],
    );
    // Tenant A's key id is invisible to tenant B (RLS), so the moved value cannot be opened.
    await expect(balances.summaries(b)).rejects.toThrow("Protection integrity");
    await admin.query(
      "UPDATE vintilha.balance_references SET version = 2 WHERE id = $1",
      [first.id],
    );
    await expect(balances.summaries(a)).rejects.toThrow("Protection integrity");
  });
});

describe("Better Auth with protected identity and actual financial authorization", () => {
  it("closes signup, authenticates two provisioned users, isolates encrypted accounts and revokes issued contexts", async () => {
    const indexKey = randomBytes(32),
      installationId = randomUUID();
    const encryption = new RecordEnvelope(keys);
    const provisioner = new EncryptedIdentityStore(
      migratorPool,
      encryption,
      indexKey,
      installationId,
    );
    const store = new EncryptedIdentityStore(
      identityPool,
      encryption,
      indexKey,
      installationId,
    );
    const password = "Synthetic password only 2026!";
    await provisioner.provision(
      "a@synthetic.invalid",
      "Nome sintético privado A",
      await hashPassword(password),
      { mustChangePassword: false },
    );
    await provisioner.provision(
      "b@synthetic.invalid",
      "Nome sintético privado B",
      await hashPassword(password),
      { mustChangePassword: false },
    );
    await expect(
      store.provision("denied@synthetic.invalid", "denied", "invalid"),
    ).rejects.toMatchObject({ problems: ["operationalIdentity"] });
    const origin = "http://127.0.0.1:3199";
    const auth = createIdentityAuth(store, {
      origin,
      secret: randomBytes(32).toString("hex"),
    });
    const access = new BetterAuthAccess(auth, store);
    const cases = new Accounts(
      access,
      new PostgresAccounts(new TenantDatabase(pool, access)),
    );
    const request = (path: string, body: object, cookie?: string) =>
      auth.handler(
        new Request(`${origin}/api/auth/${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin,
            ...(cookie ? { cookie } : {}),
          },
          body: JSON.stringify(body),
        }),
      );
    const closed = await request("sign-up/email", {
      email: "closed@synthetic.invalid",
      password,
      name: "Closed",
    });
    expect(closed.ok).toBe(false);
    const loginA = await request("sign-in/email", {
      email: "a@synthetic.invalid",
      password,
    });
    expect(loginA.status).toBe(200);
    const bodyA = await loginA.json();
    const cookieA = loginA.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    expect(bodyA.user.name).toBe("Nome sintético privado A");
    const loginB = await request("sign-in/email", {
      email: "b@synthetic.invalid",
      password,
    });
    expect(loginB.status).toBe(200);
    const cookieB = loginB.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const account = await cases.create(cookieA, details);
    expect(await cases.get(cookieA, account.id)).toEqual(account);
    expect(await cases.list(cookieB)).toEqual([]);
    await expect(cases.get(cookieB, account.id)).rejects.toMatchObject({
      code: "notFound",
    });
    const grant = await access.authorize(cookieA, "accounts:read");
    await expect(
      new PostgresAccounts(new TenantDatabase(pool, access)).list({
        ...grant,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const raw = (
      await admin.query(
        "SELECT row_to_json(r)::text AS row FROM vintilha_identity.records r",
      )
    ).rows
      .map((row) => row.row)
      .join("\n");
    expect(raw).toContain("a@synthetic.invalid");
    for (const secret of [
      password,
      bodyA.token,
      "Nome sintético privado A",
      "Nome sintético privado B",
    ])
      expect(raw).not.toContain(secret);
    const logout = await request("sign-out", {}, cookieA);
    expect(logout.ok).toBe(true);
    await expect(access.verify(grant, "accounts:read")).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(cases.list(cookieA)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(await cases.list(cookieB)).toEqual([]);
  });

  it("enrolls TOTP, stores protected recovery material and requires the second factor before financial access", async () => {
    const indexKey = randomBytes(32),
      installationId = randomUUID(),
      encryption = new RecordEnvelope(keys);
    const store = new EncryptedIdentityStore(
      identityPool,
      encryption,
      indexKey,
      installationId,
    );
    const provisioner = new EncryptedIdentityStore(
      migratorPool,
      encryption,
      indexKey,
      installationId,
    );
    const password = "Another synthetic password 2026!";
    await provisioner.provision(
      "mfa@synthetic.invalid",
      "MFA Sintético",
      await hashPassword(password),
      { mustChangePassword: false },
    );
    const origin = "http://127.0.0.1:3199",
      auth = createIdentityAuth(store, {
        origin,
        secret: randomBytes(32).toString("hex"),
      });
    const request = (path: string, body: object, cookie?: string) =>
      auth.handler(
        new Request(`${origin}/api/auth/${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin,
            ...(cookie ? { cookie } : {}),
          },
          body: JSON.stringify(body),
        }),
      );
    const cookiesOf = (response: Response) =>
      response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
    const login = await request("sign-in/email", {
      email: "mfa@synthetic.invalid",
      password,
    });
    expect(login.ok).toBe(true);
    const cookie = cookiesOf(login);
    const enable = await request("two-factor/enable", { password }, cookie);
    expect(enable.ok).toBe(true);
    const enrollment = await enable.json();
    const secret = new URL(enrollment.totpURI).searchParams.get("secret")!;
    const code = await createOTP(base32.decode(secret)).totp();
    const confirmed = await request("two-factor/verify-totp", { code }, cookie);
    expect(confirmed.ok).toBe(true);
    const confirmedCookie = cookiesOf(confirmed) || cookie;
    await request("sign-out", {}, confirmedCookie);
    const challenge = await request("sign-in/email", {
      email: "mfa@synthetic.invalid",
      password,
    });
    expect(challenge.ok).toBe(true);
    expect((await challenge.json()).twoFactorRedirect).toBe(true);
    const pending = cookiesOf(challenge);
    const access = new BetterAuthAccess(auth, store);
    await expect(
      access.authorize(pending, "accounts:read"),
    ).rejects.toMatchObject({ code: "unauthenticated" });
    const verify = await request(
      "two-factor/verify-backup-code",
      { code: enrollment.backupCodes[0] },
      pending,
    );
    expect(verify.ok).toBe(true);
    expect(
      (await access.authorize(cookiesOf(verify), "accounts:read")).tenantId,
    ).toBeTruthy();
    const raw = (
      await admin.query(
        "SELECT envelope FROM vintilha_identity.records WHERE model='twoFactor'",
      )
    ).rows
      .map((row) => row.envelope)
      .join("");
    expect(raw).not.toContain(secret);
    expect(raw).not.toContain(enrollment.backupCodes[0]);
  });
});

describe("session checks of one request", () => {
  const entryOf = (accountId: string) => ({
    requestId: randomUUID(),
    details: {
      kind: "expense",
      amount: "12.34",
      currency: "BRL",
      accountId,
      destinationAccountId: null,
      date: "2026-11-02",
      destinationDate: null,
      description: "Compra sintética",
      payee: "",
      notes: "",
      categoryId: null,
      tagIds: [],
      status: "posted",
    },
  });
  const signOut = (person: Awaited<ReturnType<typeof workerPerson>>) =>
    admin.query(
      "DELETE FROM vintilha_identity.records WHERE model = 'session' AND owner_id = $1",
      [person.owner.actorId],
    );
  const block = (person: Awaited<ReturnType<typeof workerPerson>>) =>
    admin.query(
      "UPDATE vintilha_identity.access_accounts SET blocked = true WHERE user_id = $1",
      [person.owner.actorId],
    );
  const entriesOf = async (tenantId: string) =>
    (
      await admin.query(
        "SELECT id FROM vintilha.ledger_entries WHERE tenant_id = $1",
        [tenantId],
      )
    ).rows.length;

  it("checks at the start and at the end of a read, and again before each commit", async () => {
    const person = await workerPerson();
    const account = await person.services.accounts.create(
      person.cookie,
      details,
    );
    const identity = vi.spyOn(person.access, "identity");
    await withRequestSession(async () => {
      for (let round = 0; round < 4; round++)
        await person.services.ledger.query(person.cookie);
    });
    expect(identity).toHaveBeenCalledTimes(2);
    identity.mockClear();
    await withRequestSession(() =>
      person.services.ledger.create(person.cookie, entryOf(account.id)),
    );
    expect(identity).toHaveBeenCalledTimes(3);
    identity.mockClear();
    // Outside a request nothing is reused.
    await person.services.ledger.query(person.cookie);
    expect(identity.mock.calls.length).toBeGreaterThan(3);
  });

  it.each([
    ["signed out", signOut, "unauthenticated"],
    ["blocked", block, "forbidden"],
  ] as const)(
    "gives nothing to a person %s during a read",
    async (_, revoke, code) => {
      const person = await workerPerson();
      await expect(
        withRequestSession(async () => {
          const before = await person.services.accounts.list(person.cookie);
          await revoke(person);
          return before;
        }),
      ).rejects.toMatchObject({ code });
      await expect(
        withRequestSession(() => person.services.accounts.list(person.cookie)),
      ).rejects.toMatchObject({ code });
    },
  );

  it.each([
    ["signed out", signOut, "unauthenticated"],
    ["blocked", block, "forbidden"],
  ] as const)(
    "saves nothing for a person %s before the commit",
    async (_, revoke, code) => {
      const person = await workerPerson();
      const account = await person.services.accounts.create(
        person.cookie,
        details,
      );
      const context = await person.access.authorize(
        person.cookie,
        "ledger:write",
      );
      await expect(
        withRequestSession(async () => {
          await person.services.ledger.query(person.cookie);
          await revoke(person);
          return person.services.ledger.create(
            person.cookie,
            entryOf(account.id),
          );
        }),
      ).rejects.toMatchObject({ code });
      // Also when only the transaction itself is left to run.
      await expect(
        withRequestSession(() =>
          person.database.run(context, "ledger:write", async () => undefined),
        ),
      ).rejects.toMatchObject({ code });
      expect(await entriesOf(person.owner.tenantId)).toBe(0);
    },
  );

  it("never shares a confirmed owner between two people served at the same time", async () => {
    const [one, two] = [await workerPerson(), await workerPerson()];
    const [first, second] = await Promise.all(
      [one, two].map((person) =>
        person.services.accounts.create(person.cookie, details),
      ),
    );
    const lists = await Promise.all(
      [one, two].map((person) =>
        withRequestSession(async () => {
          const context = await person.access.authorize(
            person.cookie,
            "accounts:read",
          );
          expect(context.tenantId).toBe(person.owner.tenantId);
          return person.services.accounts.list(person.cookie);
        }),
      ),
    );
    expect(lists.map((list) => list.map((item) => item.id))).toEqual([
      [first!.id],
      [second!.id],
    ]);
    // A context confirmed for one person opens nothing for the other, even inside a request.
    const context = await one.access.authorize(one.cookie, "accounts:read");
    await expect(
      withRequestSession(() =>
        two.database.run(context, "accounts:read", async () => undefined),
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("checks a session while an identity write holds the line, and refuses to write there", async () => {
    const person = await workerPerson();
    const writer = await admin.connect();
    try {
      await writer.query("BEGIN");
      await writer.query("SELECT pg_advisory_xact_lock(842715390124::bigint)");
      expect(
        (await person.access.authorize(person.cookie, "accounts:read"))
          .tenantId,
      ).toBe(person.owner.tenantId);
    } finally {
      await writer.query("ROLLBACK");
      writer.release();
    }
    const store = new EncryptedIdentityStore(
      identityPool,
      new RecordEnvelope(keys),
      randomBytes(32),
      randomUUID(),
    );
    await expect(
      store.reading((client) =>
        client.query("DELETE FROM vintilha_identity.records WHERE false"),
      ),
    ).rejects.toThrow("Identity persistence unavailable");
  });
});

describe("persistent encrypted ledger and balance references", () => {
  // Fresh tenants: earlier tamper tests intentionally leave corrupted rows for a/b.
  const c = workspace.start().token,
    d = workspace.start().token;
  beforeAll(async () => {
    for (const token of [c, d]) {
      const context = await workspace.authorize(token, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
    }
  });
  const build = (runtimePool: Pool = pool) => {
    const database = new TenantDatabase(runtimePool, workspace);
    const enc = new TenantKeys(keys);
    const accountRepo = new PostgresAccounts(database);
    const ledgerRepo = new PostgresLedger(database, enc);
    const clock = () => "2026-11-02T12:00:00.000Z";
    return {
      accounts: new Accounts(workspace, accountRepo),
      ledger: new Ledger(workspace, ledgerRepo, accountRepo, {
        id: nextEntityId,
        now: clock,
      }),
      balances: new Balances(
        workspace,
        new PostgresBalances(database, enc),
        ledgerRepo,
        accountRepo,
        clock,
      ),
    };
  };
  const entry = (
    accountId: string,
    overrides: Record<string, unknown> = {},
  ) => ({
    kind: "expense",
    amount: "100.00",
    currency: "BRL",
    accountId,
    destinationAccountId: null,
    date: "2026-11-02",
    destinationDate: null,
    description: "Compra sintética protegida",
    payee: "Loja inventada",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
    ...overrides,
  });
  it("persists entries, labels and idempotent requests without plaintext", async () => {
    const app = build();
    const account = await app.accounts.create(c, details, randomUUID());
    const label = await app.ledger.saveLabel(c, {
      name: "Mercado sintético",
      type: "category",
      parentId: null,
    });
    const body = {
      requestId: randomUUID(),
      details: entry(account.id, { categoryId: label.id }),
    };
    const [first, repeat] = await Promise.all([
      app.ledger.create(c, body),
      app.ledger.create(c, body),
    ]);
    expect(repeat.id).toBe(first.id);
    // Reopen with new instances: durable across the adapter lifecycle.
    const reopened = build();
    const stored = await reopened.ledger.get(c, first.id);
    expect(stored.amount).toBe("100.00");
    expect(stored.history).toHaveLength(1);
    const edited = await reopened.ledger.update(c, first.id, {
      version: 1,
      details: entry(account.id, {
        categoryId: label.id,
        description: "Descrição corrigida",
      }),
    });
    expect(edited.version).toBe(2);
    expect(edited.history).toHaveLength(2);
    expect(edited.origin.original.description).toBe(
      "Compra sintética protegida",
    );
    await expect(
      reopened.ledger.update(c, first.id, {
        version: 1,
        details: entry(account.id),
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    // Repeating the creation returns the existing record, never a duplicate.
    expect((await reopened.ledger.create(c, body)).id).toBe(first.id);
    const rows = await admin.query(
      "SELECT row_to_json(e)::text AS row FROM vintilha.ledger_entries e WHERE id = $1",
      [first.id],
    );
    // Only the amount (and the audit snapshots that repeat it) is sealed.
    expect(rows.rows[0].row).not.toContain("100.00");
    expect(rows.rows[0].row).not.toContain("Compra sintética protegida");
    // Dates, descriptions, categories and status are readable so SQL can filter them.
    for (const readable of [
      "Descrição corrigida",
      "2026-11-02",
      "Loja inventada",
    ])
      expect(rows.rows[0].row).toContain(readable);
    const labels = await admin.query(
      "SELECT row_to_json(l)::text AS row FROM vintilha.ledger_labels l",
    );
    expect(labels.rows.map((r) => r.row).join()).toContain("Mercado sintético");
    // The date filter runs in SQL: an out-of-range window returns no entries and decrypts nothing.
    const window = await admin.query(
      "SELECT count(*)::int AS n FROM vintilha.ledger_entries WHERE entry_date BETWEEN '2026-01-01' AND '2026-01-31'",
    );
    expect(window.rows[0].n).toBe(0);
    expect(
      (await reopened.ledger.query(c, { from: "2026-01-01", to: "2026-01-31" }))
        .entries,
    ).toHaveLength(0);
  });
  it("isolates tenants and rejects cross-tenant accounts and deletes", async () => {
    const app = build();
    const mine = await app.accounts.create(c, details, randomUUID());
    const theirs = await app.accounts.create(d, details, randomUUID());
    const created = await app.ledger.create(c, {
      requestId: randomUUID(),
      details: entry(mine.id),
    });
    await expect(app.ledger.get(d, created.id)).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      app.ledger.create(c, {
        requestId: randomUUID(),
        details: entry(theirs.id),
      }),
    ).rejects.toMatchObject({ code: "notFound" });
    expect((await app.ledger.query(d, {})).entries).toHaveLength(0);
    await expect(
      pool.query("DELETE FROM vintilha.ledger_entries"),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("calculates balances from the D-28 reference and keeps revisions", async () => {
    const app = build();
    const account = await app.accounts.create(c, details, randomUUID());
    const none = await app.balances.summary(c, account.id);
    expect(none.status).toBe("unavailable");
    expect(none.balance).toBeNull();
    for (const [date, kind, amount, status] of [
      ["2026-10-31", "expense", "40.00", "posted"],
      ["2026-11-01", "income", "500.00", "posted"],
      ["2026-11-01", "expense", "120.50", "posted"],
      ["2026-11-02", "expense", "10.00", "pending"],
    ])
      await app.ledger.create(c, {
        requestId: randomUUID(),
        details: entry(account.id, { date, kind, amount, status }),
      });
    expect((await app.balances.summary(c, account.id)).balance).toBeNull();
    const set = await app.balances.setReference(c, account.id, {
      version: null,
      date: "2026-11-01",
      amount: "1000",
      note: "extrato inventado",
    });
    // 1000 before the day's movements, +500 -120.50; earlier and pending are not counted.
    expect(set.balance).toBe("1379.50");
    expect(set.movementsBeforeReference).toBe(1);
    expect(set.pendingCount).toBe(1);
    await expect(
      app.balances.setReference(c, account.id, {
        version: null,
        date: "2026-11-01",
        amount: "1",
        note: "",
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    const revised = await app.balances.setReference(c, account.id, {
      version: 1,
      date: "2026-10-31",
      amount: "-50.5",
      note: "revisão",
    });
    expect(revised.balance).toBe("289.00");
    expect(revised.movementsBeforeReference).toBe(0);
    expect(await app.balances.history(c, account.id)).toHaveLength(1);
    await expect(app.balances.summary(d, account.id)).rejects.toMatchObject({
      code: "notFound",
    });
    const raw = await admin.query(
      "SELECT row_to_json(r)::text AS row FROM vintilha.balance_references r WHERE id = $1",
      [account.id],
    );
    // The balance and the older revisions are sealed; the date and note stay readable.
    expect(raw.rows[0].row).not.toContain('"amount"');
    expect(raw.rows[0].row).not.toContain("history");
    expect(raw.rows[0].row).toContain("revisão");
    // The first note only survives inside the sealed history.
    expect(raw.rows[0].row).not.toContain("extrato inventado");
  });
});

describe("encrypted state store for cards, planning and investments", () => {
  const e = workspace.start().token,
    f = workspace.start().token;
  beforeAll(async () => {
    for (const token of [e, f]) {
      const context = await workspace.authorize(token, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
    }
  });
  const build = (runtimePool: Pool = pool) => {
    const database = new TenantDatabase(runtimePool, workspace);
    const enc = new TenantKeys(keys);
    const accountRepo = new PostgresAccounts(database);
    const ledgerRepo = new PostgresLedger(database, enc);
    const clock = () => "2026-11-10T12:00:00.000Z";
    const ledger = new Ledger(workspace, ledgerRepo, accountRepo, {
      id: randomUUID,
      now: clock,
    });
    const balances = new Balances(
      workspace,
      new PostgresBalances(database, enc),
      ledgerRepo,
      accountRepo,
      clock,
    );
    const cards = new Cards(
      workspace,
      new PostgresCards(database, enc),
      ledgerRepo,
      accountRepo,
      { id: randomUUID, today: () => "2026-11-12", now: clock },
    );
    return {
      accounts: new Accounts(workspace, accountRepo),
      ledger,
      cards,
      planning: new Planning(
        workspace,
        new PostgresPlanning(database, enc),
        ledgerRepo,
        accountRepo,
        cards,
        balances,
        { id: randomUUID, today: () => "2026-11-12", now: clock },
      ),
      investments: new Investments(
        workspace,
        new PostgresInvestments(database, enc),
        accountRepo,
        ledgerRepo,
        balances,
        cards,
        { id: randomUUID, today: () => "2026-11-12", now: clock },
      ),
    };
  };
  it("persists cards, invoices and payments encrypted, versioned and isolated", async () => {
    const app = build();
    const account = await app.accounts.create(e, details, randomUUID());
    const card = await app.cards.create(e, {
      nickname: "Cartão protegido sintético",
      institutionId: null,
      last4: "4321",
      product: "Produto inventado",
      closingDay: 10,
      dueDay: 17,
      creditLimit: "5000.00",
      payAccountId: account.id,
      currency: "BRL",
    });
    const request = {
      requestId: randomUUID(),
      details: {
        kind: "purchase",
        date: "2026-10-20",
        description: "Compra cifrada sintética",
        merchant: "",
        amount: "100.00",
        installments: 3,
        installmentNumber: null,
        firstCycle: "2026-11",
        categoryId: null,
        refundOf: null,
      },
    };
    const first = await app.cards.addCharge(e, card.id, request);
    expect(first.version).toBe(1);
    // A fresh composition (new adapters) sees the same data and the retry stays idempotent.
    const reopened = build();
    expect((await reopened.cards.addCharge(e, card.id, request)).id).toBe(
      first.id,
    );
    const { invoices } = await reopened.cards.invoices(e, card.id);
    expect(invoices.find((i) => i.cycle === "2026-11")!.total).toBe("33.34");
    await reopened.cards.pay(e, card.id, {
      requestId: randomUUID(),
      cycle: "2026-11",
      accountId: account.id,
      date: "2026-11-15",
      amount: "33.34",
    });
    expect(
      (await reopened.cards.invoices(e, card.id)).invoices.find(
        (i) => i.cycle === "2026-11",
      )!.status,
    ).toBe("paid");
    for (const table of ["cards", "card_charges"]) {
      const raw = await admin.query(
        `SELECT row_to_json(t)::text AS row FROM vintilha.${table} t`,
      );
      const text = raw.rows.map((r) => r.row).join();
      // Only monetary values are sealed; names, last digits and descriptions stay readable.
      expect(text).not.toContain("5000");
      expect(text).not.toContain("100.00");
      for (const readable of ["Cartão protegido", "4321"])
        if (table === "cards") expect(text).toContain(readable);
      if (table === "card_charges") expect(text).toContain("Compra cifrada");
    }
    await expect(app.cards.get(f, card.id)).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      pool.query("DELETE FROM vintilha.cards"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      pool.query("DELETE FROM vintilha.card_charges"),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("persists planning and investments encrypted and refuses tampered or moved ciphertext", async () => {
    const app = build();
    const account = await app.accounts.create(
      e,
      { ...details, type: "investment" },
      randomUUID(),
    );
    const goal = await app.planning.createGoal(e, {
      kind: "goal",
      name: "Meta cifrada sintética",
      target: "1200.00",
      deadline: "2027-05-10",
      priority: 1,
      accountId: account.id,
      categoryId: null,
      emergencyMonths: null,
      essentialCategoryIds: [],
      essentialMonthly: null,
    });
    await app.planning.changeGoal(e, goal.id, {
      action: "contribute",
      version: goal.version,
      requestId: randomUUID(),
      date: "2026-11-01",
      amount: "100.00",
      note: "",
    });
    const asset = await app.investments.createAsset(e, {
      name: "Ativo cifrado sintético",
      ticker: "CIFR11",
      assetClass: "fii",
      listed: true,
      currency: "BRL",
    });
    await app.investments.declare(e, {
      accountId: account.id,
      assetId: asset.id,
      effectiveDate: "2026-10-01",
      quantity: "10",
      costTotal: null,
      cause: "initial",
      note: "",
    });
    await app.investments.addQuote(e, {
      assetId: asset.id,
      date: "2026-11-09",
      price: "12.5",
      nature: "close",
      source: "",
    });
    expect((await build().investments.portfolio(e)).total).toBe("125.00");
    expect((await build().planning.goals(e)).totalReserved).toBe("100.00");
    const rawOf = async (table: string) =>
      (
        await admin.query(
          `SELECT row_to_json(t)::text AS row FROM vintilha.${table} t`,
        )
      ).rows
        .map((r) => r.row)
        .join();
    // Names, tickers and dates are readable; targets, contributions and quantities are sealed.
    expect(await rawOf("planning_goals")).toContain("Meta cifrada");
    expect(await rawOf("planning_goals")).not.toContain("1200.00");
    expect(await rawOf("invest_assets")).toContain("CIFR11");
    expect(await rawOf("invest_declarations")).toContain("2026-10-01");
    expect(await rawOf("invest_declarations")).not.toContain('"quantity"');
    // Public market prices are readable.
    expect(await rawOf("invest_quotes")).toContain("12.5");
    await expect(app.investments.portfolio(f)).resolves.toMatchObject({
      holdings: [],
    });
    // Swapping the sealed values of two rows must fail authentication, never decrypt silently.
    const second = await app.investments.declare(e, {
      accountId: account.id,
      assetId: asset.id,
      effectiveDate: "2026-11-01",
      quantity: "25",
      costTotal: null,
      cause: "buy",
      note: "",
    });
    expect(second.declaration.version).toBe(1);
    await admin.query(
      `UPDATE vintilha.invest_declarations a SET secret = b.secret FROM vintilha.invest_declarations b
       WHERE a.id <> b.id AND a.asset_id = b.asset_id AND a.id = $1`,
      [second.declaration.id],
    );
    await expect(build().investments.portfolio(e)).rejects.toMatchObject({
      name: "ProtectionFailure",
    });
  });
});

describe("tenant data keys for financial values", () => {
  const g = workspace.start().token,
    h = workspace.start().token,
    k = workspace.start().token;
  beforeAll(async () => {
    for (const token of [g, h, k]) {
      const context = await workspace.authorize(token, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
    }
  });
  /** Counts KeyProvider (KMS in production) calls made by one simulated process. */
  const counting = (provider: KeyProvider = keys) => {
    const calls = { wrap: 0, unwrap: 0 };
    const counted: KeyProvider = {
      wrap: (key, aad) => {
        calls.wrap++;
        return provider.wrap(key, aad);
      },
      unwrap: (key, aad) => {
        calls.unwrap++;
        return provider.unwrap(key, aad);
      },
    };
    return { calls, tenantKeys: new TenantKeys(counted) };
  };
  const build = (tenantKeys: TenantKeyService, runtimePool = pool) => {
    const database = new TenantDatabase(runtimePool, workspace);
    const accountRepo = new PostgresAccounts(database);
    const ledgerRepo = new PostgresLedger(database, tenantKeys);
    const clock = () => "2026-11-02T12:00:00.000Z";
    const ledger = new Ledger(workspace, ledgerRepo, accountRepo, {
      id: randomUUID,
      now: clock,
    });
    return {
      database,
      accounts: new Accounts(workspace, accountRepo),
      ledger,
      balances: new Balances(
        workspace,
        new PostgresBalances(database, tenantKeys),
        ledgerRepo,
        accountRepo,
        clock,
      ),
      cards: new Cards(
        workspace,
        new PostgresCards(database, tenantKeys),
        ledgerRepo,
        accountRepo,
        { id: randomUUID, today: () => "2026-11-12", now: clock },
      ),
    };
  };
  const entry = (accountId: string, amount: string) => ({
    kind: "expense" as const,
    amount,
    currency: "BRL",
    accountId,
    destinationAccountId: null,
    date: "2026-11-02",
    destinationDate: null,
    description: "Lançamento sintético de chave",
    payee: "",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted" as const,
  });
  const keyRows = async (tenantId: string) =>
    (
      await admin.query(
        "SELECT id::text AS id, purpose, version FROM vintilha.data_keys WHERE tenant_id = $1 ORDER BY version",
        [tenantId],
      )
    ).rows;
  const sealedKeyIds = async (tenantId: string) =>
    (
      await admin.query(
        "SELECT secret FROM vintilha.ledger_entries WHERE tenant_id = $1",
        [tenantId],
      )
    ).rows.map((row) => {
      const envelope = JSON.parse(row.secret);
      expect(envelope.format).toBe(2);
      expect(envelope).not.toHaveProperty("wrappedKey");
      return String(envelope.keyId);
    });

  it("creates one DEK per tenant once, even under concurrent first use, and reuses it for every value", async () => {
    const first = counting(),
      second = counting();
    const web = build(first.tenantKeys),
      worker = build(second.tenantKeys, workerPool);
    const gc = await workspace.authorize(g, "ledger:read");
    const account = await web.accounts.create(g, details, randomUUID());
    // Two simulated processes race to create the tenant's first key from different connections.
    await Promise.all([
      web.ledger.create(g, {
        requestId: randomUUID(),
        details: entry(account.id, "10.00"),
      }),
      worker.balances.setReference(g, account.id, {
        version: null,
        date: "2026-11-01",
        amount: "500.00",
        note: "",
      }),
      worker.cards.create(g, {
        nickname: "Cartão de chave sintético",
        institutionId: null,
        last4: "1111",
        product: "",
        closingDay: 10,
        dueDay: 17,
        creditLimit: "900.00",
        payAccountId: account.id,
        currency: "BRL",
      }),
    ]);
    for (let index = 0; index < 20; index++)
      await web.ledger.create(g, {
        requestId: randomUUID(),
        details: entry(account.id, `${index + 1}.25`),
      });
    const rows = await keyRows(gc.tenantId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ purpose: "values", version: 1 });
    const ids = await sealedKeyIds(gc.tenantId);
    expect(ids).toHaveLength(21);
    expect(new Set(ids)).toEqual(new Set([rows[0].id]));
    for (const table of ["balance_references", "cards"]) {
      const { rows: sealed } = await admin.query(
        `SELECT secret FROM vintilha.${table} WHERE tenant_id = $1`,
        [gc.tenantId],
      );
      expect(sealed.map((row) => JSON.parse(row.secret).keyId)).toEqual([
        rows[0].id,
      ]);
    }
    // The KMS wraps a new DEK only on creation; a lost race costs one unwrap of the winner.
    expect(first.calls.wrap + second.calls.wrap).toBeLessThanOrEqual(2);
    expect(first.calls.unwrap + second.calls.unwrap).toBeLessThanOrEqual(1);
    // Another tenant receives its own, independent key.
    const other = build(first.tenantKeys);
    const hAccount = await other.accounts.create(h, details, randomUUID());
    await other.ledger.create(h, {
      requestId: randomUUID(),
      details: entry(hAccount.id, "77.00"),
    });
    const hc = await workspace.authorize(h, "ledger:read");
    const hRows = await keyRows(hc.tenantId);
    expect(hRows).toHaveLength(1);
    expect(hRows[0].id).not.toBe(rows[0].id);
  });

  it("unwraps a cached DEK once per process and makes no further KeyProvider calls", async () => {
    const fresh = counting();
    const app = build(fresh.tenantKeys);
    const read = await app.ledger.query(g, {});
    expect(read.entries).toHaveLength(21);
    expect(fresh.calls).toEqual({ wrap: 0, unwrap: 1 });
    for (let index = 0; index < 5; index++) {
      await app.ledger.query(g, {});
      await app.balances.summaries(g);
      await app.cards.list(g);
    }
    const account = (await app.accounts.list(g))[0]!;
    await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id, "3.50"),
    });
    expect(fresh.calls).toEqual({ wrap: 0, unwrap: 1 });
    // After the cache window the DEK is unwrapped again, still once.
    let now = Date.now(),
      unwraps = 0;
    const short = new TenantKeys(
      {
        wrap: (key, aad) => keys.wrap(key, aad),
        unwrap: (key, aad) => {
          unwraps++;
          return keys.unwrap(key, aad);
        },
      },
      { ttlMs: 1000, now: () => now },
    );
    const timed = build(short);
    await timed.ledger.query(g, {});
    await timed.ledger.query(g, {});
    expect(unwraps).toBe(1);
    now += 1001;
    await timed.ledger.query(g, {});
    expect(unwraps).toBe(2);
  });

  it("rotates to a new current version while older values stay readable", async () => {
    const tenantKeys = new TenantKeys(keys);
    const app = build(tenantKeys);
    const gc = await workspace.authorize(g, "ledger:write");
    const rotated = await app.database.run(gc, "ledger:write", (tx) =>
      tenantKeys.rotate(gc.tenantId, new PostgresDataKeys(tx, gc.tenantId)),
    );
    expect(rotated.version).toBe(2);
    const account = (await app.accounts.list(g))[0]!;
    const created = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id, "42.00"),
    });
    const rows = await keyRows(gc.tenantId);
    expect(rows.map((row) => row.version)).toEqual([1, 2]);
    const { rows: sealed } = await admin.query(
      "SELECT secret FROM vintilha.ledger_entries WHERE id = $1",
      [created.id],
    );
    expect(JSON.parse(sealed[0].secret).keyId).toBe(rotated.id);
    expect(new Set(await sealedKeyIds(gc.tenantId))).toEqual(
      new Set([rows[0].id, rows[1].id]),
    );
    // A new process opens both versions: one unwrap per key version, none per value.
    const fresh = counting();
    const entries = (await build(fresh.tenantKeys).ledger.query(g, {})).entries;
    expect(entries).toHaveLength(23);
    expect(entries.find((item) => item.id === created.id)?.amount).toBe(
      "42.00",
    );
    expect(entries.some((item) => item.amount === "1.25")).toBe(true);
    expect(fresh.calls).toEqual({ wrap: 0, unwrap: 2 });
  });

  it("keeps key rows append-only, tenant-scoped and under forced RLS", async () => {
    const gc = await workspace.authorize(g, "ledger:read"),
      hc = await workspace.authorize(h, "ledger:read");
    const { rows: table } = await admin.query(
      "SELECT relrowsecurity AND relforcerowsecurity AS forced FROM pg_class WHERE oid = 'vintilha.data_keys'::regclass",
    );
    expect(table[0].forced).toBe(true);
    // Another tenant cannot see the key rows, even when asking for them explicitly.
    const visible = await new TenantDatabase(pool, workspace).run(
      hc,
      "ledger:read",
      async (tx) =>
        (
          await tx.execute(
            sql`SELECT tenant_id::text AS tenant_id FROM vintilha.data_keys`,
          )
        ).rows,
    );
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.every((row) => row.tenant_id === hc.tenantId)).toBe(true);
    for (const runtimePool of [pool, workerPool]) {
      expect(
        (await runtimePool.query("SELECT * FROM vintilha.data_keys")).rows,
      ).toEqual([]);
      const connection = await runtimePool.connect();
      try {
        for (const statement of [
          "UPDATE vintilha.data_keys SET version = version",
          "DELETE FROM vintilha.data_keys",
          "TRUNCATE vintilha.data_keys",
        ]) {
          await connection.query("BEGIN");
          await connection.query(
            "SELECT set_config('vintilha.tenant_id', $1, true)",
            [gc.tenantId],
          );
          await expect(connection.query(statement)).rejects.toMatchObject({
            code: "42501",
          });
          await connection.query("ROLLBACK");
        }
        await connection.query("BEGIN");
        await connection.query(
          "SELECT set_config('vintilha.tenant_id', $1, true)",
          [hc.tenantId],
        );
        await expect(
          connection.query(
            "INSERT INTO vintilha.data_keys (tenant_id, id, purpose, version, kek_reference, wrapped_key) VALUES ($1, $2, 'values', 9, 'local-v1', 'AAAA')",
            [gc.tenantId, randomUUID()],
          ),
        ).rejects.toMatchObject({ code: "42501" });
        await connection.query("ROLLBACK");
      } finally {
        await connection.query("ROLLBACK");
        connection.release();
      }
    }
    // A value of tenant G cannot be opened in tenant H's scope, even with H's own key at hand.
    const { rows: sealed } = await admin.query(
      "SELECT id::text AS id, version, secret FROM vintilha.ledger_entries WHERE tenant_id = $1 LIMIT 1",
      [gc.tenantId],
    );
    const tenantKeys = new TenantKeys(keys);
    await expect(
      new TenantDatabase(pool, workspace).run(hc, "ledger:read", (tx) =>
        tenantKeys
          .cipher(hc.tenantId, new PostgresDataKeys(tx, hc.tenantId))
          .open(
            {
              tenantId: hc.tenantId,
              entityId: sealed[0].id,
              purpose: "ledger-entry",
              version: sealed[0].version,
            },
            sealed[0].secret,
          ),
      ),
    ).rejects.toThrow("Protection integrity");
  });

  it("rolls back key creation and data when the key provider fails, without plaintext fallback", async () => {
    const kc = await workspace.authorize(k, "ledger:read");
    const unavailable: KeyProvider = {
      wrap: async () => {
        throw new Error("provider secret");
      },
      unwrap: async () => {
        throw new Error("provider secret");
      },
    };
    const failing = build(new TenantKeys(unavailable));
    const account = await failing.accounts.create(k, details, randomUUID());
    await expect(
      failing.ledger.create(k, {
        requestId: randomUUID(),
        details: entry(account.id, "15.00"),
      }),
    ).rejects.toThrow(/^Protection unavailable$/);
    expect(await keyRows(kc.tenantId)).toEqual([]);
    const { rows } = await admin.query(
      "SELECT count(*)::int AS n FROM vintilha.ledger_entries WHERE tenant_id = $1",
      [kc.tenantId],
    );
    expect(rows[0].n).toBe(0);
    const good = build(new TenantKeys(keys));
    await good.ledger.create(k, {
      requestId: randomUUID(),
      details: entry(account.id, "15.00"),
    });
    expect(await keyRows(kc.tenantId)).toHaveLength(1);
    // A process holding no cached DEK and no key access fails explicitly instead of reading empty.
    await expect(failing.ledger.query(k, {})).rejects.toThrow(
      /^Protection unavailable$/,
    );
  });
});

describe("password policy transactions", () => {
  it("atomically changes once, rejects stale in-flight session issuance and preserves state when audit fails", async () => {
    const indexKey = randomBytes(32),
      installationId = randomUUID(),
      encryption = new RecordEnvelope(keys);
    const provisioner = new EncryptedIdentityStore(
      migratorPool,
      encryption,
      indexKey,
      installationId,
    );
    const store = new EncryptedIdentityStore(
      identityPool,
      encryption,
      indexKey,
      installationId,
    );
    const initial = "Transaction synthetic initial 2026!",
      chosen = "Transaction synthetic chosen 2026!";
    const { userId } = await provisioner.provision(
      "policy@synthetic.invalid",
      "Synthetic policy",
      await hashPassword(initial),
    );
    const origin = "http://127.0.0.1:3196",
      auth = createIdentityAuth(store, {
        origin,
        secret: randomBytes(32).toString("hex"),
      }),
      access = new BetterAuthAccess(auth, store);
    const service = new Administration(
      access,
      new PostgresAdministration(store),
    );
    const signIn = async (password: string) =>
      auth.handler(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify({ email: "policy@synthetic.invalid", password }),
        }),
      );
    const cookieOf = (response: Response) =>
      response.headers
        .getSetCookie()
        .map((v) => v.split(";")[0])
        .join("; ");
    const first = cookieOf(await signIn(initial)),
      second = cookieOf(await signIn(initial));
    await expect(
      service.changePassword(first, {
        currentPassword: initial,
        newPassword: initial.replace("Transaction", "Ｔransaction"),
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect((await access.identity(first)).mustChangePassword).toBe(true);
    const oldRequestStartedAt = Date.now();
    const challengeId = randomUUID();
    await store.transaction((client) =>
      store.put(client, "verification", {
        id: challengeId,
        authorizationStartedAt: Date.now(),
        identifier: `2fa-${randomUUID()}`,
        value: userId,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    );
    expect(
      (
        await admin.query(
          "SELECT owner_id FROM vintilha_identity.records WHERE id=$1",
          [challengeId],
        )
      ).rows[0]?.owner_id,
    ).toBe(userId);
    // A trigger fails only this synthetic user's audit write, after all changes.
    // A failed audit must roll back the hash, flag and session revocation together.
    await migratorPool.query(
      `CREATE FUNCTION vintilha_identity.reject_synthetic_password_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.target_id = '${userId}'::uuid AND NEW.action = 'password.changed' THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`,
    );
    await migratorPool.query(
      "CREATE TRIGGER synthetic_password_audit BEFORE INSERT ON vintilha_identity.audit_events FOR EACH ROW EXECUTE FUNCTION vintilha_identity.reject_synthetic_password_audit()",
    );
    try {
      await expect(
        service.changePassword(first, {
          currentPassword: initial,
          newPassword: chosen,
        }),
      ).rejects.toThrow("Identity persistence unavailable");
      expect((await access.identity(first)).mustChangePassword).toBe(true);
      expect(
        (
          await admin.query(
            "SELECT id FROM vintilha_identity.records WHERE id=$1",
            [challengeId],
          )
        ).rowCount,
      ).toBe(1);
      expect((await signIn(initial)).status).toBe(200);
      expect((await signIn(chosen)).ok).toBe(false);
    } finally {
      await migratorPool.query(
        "DROP TRIGGER synthetic_password_audit ON vintilha_identity.audit_events",
      );
      await migratorPool.query(
        "DROP FUNCTION vintilha_identity.reject_synthetic_password_audit()",
      );
    }
    const results = await Promise.allSettled([
      service.changePassword(first, {
        currentPassword: initial,
        newPassword: chosen,
      }),
      service.changePassword(second, {
        currentPassword: initial,
        newPassword: "Concurrent synthetic password 2026!",
      }),
    ]);
    expect(results.filter((v) => v.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((v) => v.status === "rejected")).toHaveLength(1);
    await expect(access.identity(first)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(access.identity(second)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(
      store.transaction((client) =>
        store.put(client, "session", {
          id: randomUUID(),
          userId,
          token: randomUUID(),
          authorizationStartedAt: oldRequestStartedAt,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
      ),
    ).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(
      store.transaction((client) =>
        store.put(client, "verification", {
          id: randomUUID(),
          identifier: `2fa-${randomUUID()}`,
          value: userId,
          authorizationStartedAt: oldRequestStartedAt,
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
      ),
    ).rejects.toMatchObject({ code: "unauthenticated" });
    expect(
      (
        await admin.query(
          "SELECT id FROM vintilha_identity.records WHERE id=$1",
          [challengeId],
        )
      ).rowCount,
    ).toBe(0);
    const state = await store.account(userId);
    expect(state.mustChangePassword).toBe(false);
    const events = await admin.query(
      "SELECT action FROM vintilha_identity.audit_events WHERE target_id=$1 AND action='password.changed'",
      [userId],
    );
    expect(events.rowCount).toBe(1);
  });
});

describe("administration console", () => {
  const origin = "http://127.0.0.1:3197";
  const ownerPassword = "Console owner synthetic 2026!";
  const initial = "Console initial synthetic 2026!";
  const chosen = "Console chosen synthetic 2026!";
  const erased: string[] = [];
  let ownerId: string;
  let ownerCookie: string;
  let store: EncryptedIdentityStore;
  let auth: ReturnType<typeof createIdentityAuth>;
  let access: BetterAuthAccess;
  let service: Administration;
  let financial: Accounts;

  const cookieOf = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
  const signIn = (email: string, password: string) =>
    auth.handler(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      }),
    );
  async function participant(prefix = "console") {
    const email = `${prefix}-${randomUUID()}@synthetic.invalid`;
    await service.create(ownerCookie, {
      email,
      name: "Participante sintético",
      password: initial,
    });
    const listed = await service.list(ownerCookie);
    return { email, id: listed.find((v) => v.email === email)!.userId };
  }
  async function activeParticipant(prefix?: string) {
    const person = await participant(prefix);
    await service.changePassword(
      cookieOf(await signIn(person.email, initial)),
      {
        currentPassword: initial,
        newPassword: chosen,
      },
    );
    return { ...person, cookie: cookieOf(await signIn(person.email, chosen)) };
  }
  const identityRows = async (id: string) =>
    (
      await admin.query(
        "SELECT model FROM vintilha_identity.records WHERE id=$1 OR owner_id=$1",
        [id],
      )
    ).rowCount;

  beforeAll(async () => {
    // Earlier suites signed in under index keys of their own. A real installation has one, and
    // the console reads every session: a record it cannot authenticate is refused, not skipped.
    await admin.query(
      "DELETE FROM vintilha_identity.records WHERE model='session'",
    );
    const indexKey = randomBytes(32),
      installationId = randomUUID(),
      encryption = new RecordEnvelope(keys);
    const provisioner = new EncryptedIdentityStore(
      migratorPool,
      encryption,
      indexKey,
      installationId,
    );
    store = new EncryptedIdentityStore(
      identityPool,
      encryption,
      indexKey,
      installationId,
    );
    ownerId = (
      await provisioner.provision(
        "console-owner@synthetic.invalid",
        "Console owner",
        await hashPassword(ownerPassword),
        { role: "administrator", mustChangePassword: false },
      )
    ).userId;
    auth = createIdentityAuth(store, {
      origin,
      secret: randomBytes(32).toString("hex"),
    });
    access = new BetterAuthAccess(auth, store);
    service = new Administration(access, new PostgresAdministration(store), {
      probes: [],
      facts: null,
      objects: { erase: async (tenantId) => void erased.push(tenantId) },
    });
    financial = new Accounts(
      access,
      new PostgresAccounts(new TenantDatabase(pool, access)),
    );
    ownerCookie = cookieOf(
      await signIn("console-owner@synthetic.invalid", ownerPassword),
    );
  });
  afterAll(async () => {
    await removeAdministratorRow(ownerId);
    await migratorPool.query(
      "DELETE FROM vintilha_identity.records WHERE owner_id=$1",
      [ownerId],
    );
    await migratorPool.query(
      "DELETE FROM vintilha_identity.records WHERE model='user' AND id=$1",
      [ownerId],
    );
  });

  it("has every tenant table cascade from the tenant, so none can be left behind", async () => {
    const { rows } = await admin.query(
      `SELECT c.table_name FROM information_schema.columns c
         JOIN information_schema.tables t USING (table_schema, table_name)
        WHERE c.table_schema = 'vintilha' AND c.column_name = 'tenant_id' AND t.table_type = 'BASE TABLE'
          AND NOT EXISTS (
            SELECT 1 FROM pg_constraint f
             WHERE f.conrelid = format('vintilha.%I', c.table_name)::regclass
               AND f.contype = 'f' AND f.confrelid = 'vintilha.tenants'::regclass AND f.confdeltype = 'c')`,
    );
    expect(rows).toEqual([]);
  });

  it("keeps refusing a partial delete inside the workspace", async () => {
    const { rows } = await admin.query(
      `SELECT conname FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE n.nspname = 'vintilha' AND c.contype = 'f'
          AND c.confrelid <> 'vintilha.tenants'::regclass
          AND (c.confdeltype <> 'a' OR c.condeferred OR NOT c.condeferrable)`,
    );
    expect(rows).toEqual([]);
  });

  it("gives the runtime no way to delete what it should not", async () => {
    await expect(
      pool.query(
        "DELETE FROM vintilha_identity.access_accounts WHERE user_id=$1",
        [ownerId],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    for (const statement of [
      "DELETE FROM vintilha.accounts",
      "DELETE FROM vintilha_identity.audit_events",
      "UPDATE vintilha_identity.audit_events SET action='password.changed'",
      "TRUNCATE vintilha.tenants",
    ])
      await expect(pool.query(statement)).rejects.toMatchObject({
        code: "42501",
      });
    // With no tenant in the transaction, RLS leaves nothing for the runtime to delete.
    const person = await participant();
    const tenants = await admin.query(
      "SELECT count(*)::int AS total FROM vintilha.tenants WHERE owner_user_id=$1",
      [person.id],
    );
    expect(tenants.rows[0].total).toBe(1);
    expect((await pool.query("DELETE FROM vintilha.tenants")).rowCount).toBe(0);
  });

  it("edits name and e-mail, signing in by the new address only", async () => {
    const person = await activeParticipant();
    const email = `edited-${randomUUID()}@synthetic.invalid`;
    await service.update(ownerCookie, person.id, {
      action: "edit",
      name: "  Nome editado  ",
      email: email.toUpperCase(),
    });
    const edited = await service.get(ownerCookie, person.id);
    expect(edited).toMatchObject({ name: "Nome editado", email });
    expect(edited.events.map((v) => v.action)).toContain("participant.updated");
    expect((await signIn(person.email, chosen)).ok).toBe(false);
    expect((await signIn(email, chosen)).ok).toBe(true);
    // Changing how the person is identified does not end what they are doing.
    await expect(access.identity(person.cookie)).resolves.toBeTruthy();
  });

  it("refuses an e-mail in use, and audits nothing when nothing changed", async () => {
    const first = await participant();
    const second = await participant();
    await expect(
      service.update(ownerCookie, first.id, {
        action: "edit",
        name: "Outro",
        email: second.email,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    await service.update(ownerCookie, first.id, {
      action: "edit",
      name: "Participante sintético",
      email: first.email,
    });
    const { events } = await service.get(ownerCookie, first.id);
    expect(events.map((v) => v.action)).toEqual(["participant.created"]);
  });

  it("reports access facts without tokens, and ends all sessions on request", async () => {
    const person = await activeParticipant();
    await signIn(person.email, chosen);
    const detail = await service.get(ownerCookie, person.id);
    expect(detail).toMatchObject({
      activeSessions: 2,
      twoFactorEnabled: false,
      mustChangePassword: false,
    });
    expect(detail.lastSignInAt).not.toBeNull();
    expect(JSON.stringify(detail)).not.toMatch(/"(token|password|hash)"/iu);
    await service.update(ownerCookie, person.id, { action: "revokeSessions" });
    await expect(access.identity(person.cookie)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    const after = await service.get(ownerCookie, person.id);
    expect(after.activeSessions).toBe(0);
    expect(after.blocked).toBe(false);
    expect(after.events.map((v) => v.action)).toContain(
      "participant.sessions_revoked",
    );
    expect((await signIn(person.email, chosen)).ok).toBe(true);
  });

  it("deletes the account and its whole workspace, keeping the trail and the neighbours", async () => {
    const person = await activeParticipant("erased");
    const neighbour = await activeParticipant("neighbour");
    const account = await financial.create(
      person.cookie,
      details,
      randomUUID(),
    );
    const kept = await financial.create(
      neighbour.cookie,
      details,
      randomUUID(),
    );
    const tenantOf = async (id: string) =>
      (
        await admin.query(
          "SELECT id FROM vintilha.tenants WHERE owner_user_id=$1",
          [id],
        )
      ).rows[0]?.id as string | undefined;
    const tenantId = await tenantOf(person.id);
    expect(tenantId).toBeTruthy();
    // The account above entered the change log, which must go with the workspace.
    const logged = await admin.query(
      "SELECT count(*)::int AS total FROM vintilha.sync_changes WHERE tenant_id=$1",
      [tenantId],
    );
    expect(logged.rows[0].total).toBeGreaterThan(0);

    await expect(
      service.delete(ownerCookie, person.id, {
        password: chosen,
        confirmation: person.email,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      service.delete(ownerCookie, person.id, {
        password: ownerPassword,
        confirmation: neighbour.email,
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      financial.get(person.cookie, account.id),
    ).resolves.toBeTruthy();

    await expect(
      service.delete(ownerCookie, person.id, {
        password: ownerPassword,
        confirmation: person.email.toUpperCase(),
      }),
    ).resolves.toEqual({ objectCleanupPending: false });

    expect(erased).toContain(tenantId);
    expect(await identityRows(person.id)).toBe(0);
    expect(await tenantOf(person.id)).toBeUndefined();
    // Every table, not just the ones known today.
    const { rows: tables } = await admin.query(
      "SELECT table_name FROM information_schema.columns WHERE table_schema='vintilha' AND column_name='tenant_id'",
    );
    expect(tables.length).toBeGreaterThan(20);
    for (const { table_name } of tables) {
      const { rows } = await admin.query(
        `SELECT count(*)::int AS total FROM vintilha.${table_name} WHERE tenant_id=$1`,
        [tenantId],
      );
      expect([table_name, rows[0].total]).toEqual([table_name, 0]);
    }
    await expect(
      financial.get(neighbour.cookie, kept.id),
    ).resolves.toBeTruthy();
    await expect(access.identity(person.cookie)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect((await signIn(person.email, chosen)).ok).toBe(false);
    await expect(service.get(ownerCookie, person.id)).rejects.toMatchObject({
      code: "notFound",
    });

    const trail = await service.audit(ownerCookie, { account: person.id });
    expect(trail.events[0]).toMatchObject({
      action: "participant.deleted",
      actorName: "Console owner",
      targetName: null,
    });
    expect(trail.events.map((v) => v.action)).toContain("participant.created");
    // The address can be used again by someone new.
    await service.create(ownerCookie, {
      email: person.email,
      name: "Nova pessoa",
      password: initial,
    });
  });

  it("deletes nothing when its audit event fails", async () => {
    const person = await activeParticipant();
    await migratorPool.query(
      `CREATE FUNCTION vintilha_identity.reject_synthetic_delete_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'participant.deleted' THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`,
    );
    await migratorPool.query(
      "CREATE TRIGGER synthetic_delete_audit BEFORE INSERT ON vintilha_identity.audit_events FOR EACH ROW EXECUTE FUNCTION vintilha_identity.reject_synthetic_delete_audit()",
    );
    try {
      await expect(
        service.delete(ownerCookie, person.id, {
          password: ownerPassword,
          confirmation: person.email,
        }),
      ).rejects.toThrow("Identity persistence unavailable");
    } finally {
      await migratorPool.query(
        "DROP TRIGGER synthetic_delete_audit ON vintilha_identity.audit_events",
      );
      await migratorPool.query(
        "DROP FUNCTION vintilha_identity.reject_synthetic_delete_audit()",
      );
    }
    await expect(access.identity(person.cookie)).resolves.toBeTruthy();
    expect(await identityRows(person.id)).toBeGreaterThan(1);
  });

  it("says the objects are pending when storage fails, with the account already gone", async () => {
    const failing = new Administration(
      access,
      new PostgresAdministration(store),
      {
        probes: [],
        facts: null,
        objects: {
          erase: async () => {
            throw new Error("synthetic storage failure");
          },
        },
      },
    );
    const person = await participant();
    await expect(
      failing.delete(ownerCookie, person.id, {
        password: ownerPassword,
        confirmation: person.email,
      }),
    ).resolves.toEqual({ objectCleanupPending: true });
    expect(await identityRows(person.id)).toBe(0);
  });

  it("cannot reach the administrator, and stops guessing the password", async () => {
    await expect(
      service.delete(ownerCookie, ownerId, {
        password: ownerPassword,
        confirmation: "console-owner@synthetic.invalid",
      }),
    ).rejects.toMatchObject({ code: "notFound" });
    const person = await participant();
    const limited = new Administration(
      access,
      new PostgresAdministration(store),
    );
    const guess = () =>
      limited.delete(ownerCookie, person.id, {
        password: "wrong synthetic guess",
        confirmation: person.email,
      });
    for (let attempt = 0; attempt < 5; attempt++)
      await expect(guess()).rejects.toMatchObject({ code: "forbidden" });
    await expect(guess()).rejects.toMatchObject({ code: "capacity" });
    await expect(
      limited.delete(ownerCookie, person.id, {
        password: ownerPassword,
        confirmation: person.email,
      }),
    ).rejects.toMatchObject({ code: "capacity" });
    expect(await identityRows(person.id)).toBeGreaterThan(0);
  });

  it("filters the trail by account, category, action and period, one page at a time", async () => {
    const person = await activeParticipant();
    for (const action of ["block", "reactivate", "block", "reactivate"])
      await service.update(ownerCookie, person.id, { action });
    const page = await service.audit(ownerCookie, {
      account: person.id,
      category: "security",
      limit: "3",
    });
    expect(page.events).toHaveLength(3);
    expect(page.nextCursor).not.toBeNull();
    const rest = await service.audit(ownerCookie, {
      account: person.id,
      category: "security",
      limit: "3",
      cursor: page.nextCursor!,
    });
    expect(rest.nextCursor).toBeNull();
    expect(rest.events).toHaveLength(1);
    expect(
      new Set([...page.events, ...rest.events].map((v) => v.id)).size,
    ).toBe(4);
    expect(
      [...page.events, ...rest.events].every((v) =>
        ["participant.blocked", "participant.reactivated"].includes(v.action),
      ),
    ).toBe(true);
    const only = await service.audit(ownerCookie, {
      account: person.id,
      action: "password.changed",
    });
    expect(only.events.map((v) => v.action)).toEqual(["password.changed"]);
    expect(
      (
        await service.audit(ownerCookie, {
          account: person.id,
          category: "security",
          action: "password.changed",
        })
      ).events,
    ).toEqual([]);
    const today = new Date().toLocaleDateString("en-CA", {
      timeZone: "America/Maceio",
    });
    expect(
      (
        await service.audit(ownerCookie, {
          account: person.id,
          from: "2020-01-01",
          to: "2020-12-31",
        })
      ).events,
    ).toEqual([]);
    expect(
      (await service.audit(ownerCookie, { account: person.id, from: today }))
        .events.length,
    ).toBeGreaterThan(0);
    await expect(
      service.audit(ownerCookie, { cursor: "not-a-cursor" }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      service.audit(ownerCookie, { from: "2026-02-01", to: "2026-01-01" }),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("summarizes the platform in fourteen complete days", async () => {
    await activeParticipant();
    const overview = await service.overview(ownerCookie);
    expect(overview.activity).toHaveLength(14);
    const today = overview.activity.at(-1)!;
    expect(today.accounts).toBeGreaterThan(0);
    expect(today.access).toBeGreaterThan(0);
    expect(new Set(overview.activity.map((v) => v.day)).size).toBe(14);
    expect(overview.participants).toBeGreaterThan(0);
    expect(overview.signInsLast7Days).toBeGreaterThan(0);
    expect(overview.createdLast30Days).toBeGreaterThan(0);
    expect(overview.activeSessions).toBeGreaterThan(0);
    expect(overview.events.length).toBeLessThanOrEqual(8);
    expect(overview.events[0]?.actorName).toBeTruthy();
  });
});

describe("operational provisioning failure reasons", () => {
  it("distinguishes wrong role, duplicate email and existing administrator without leaking inputs", async () => {
    const indexKey = randomBytes(32),
      installationId = randomUUID(),
      encryption = new RecordEnvelope(keys);
    const provisioner = new EncryptedIdentityStore(
      migratorPool,
      encryption,
      indexKey,
      installationId,
    );
    const runtimeStore = new EncryptedIdentityStore(
      identityPool,
      encryption,
      indexKey,
      installationId,
    );
    const email = "diagnostic-participant@synthetic.invalid",
      hash = await hashPassword("Synthetic diagnostics password 2026!");
    await expect(
      runtimeStore.provision(
        "diagnostic-denied@synthetic.invalid",
        "Synthetic denied",
        hash,
      ),
    ).rejects.toMatchObject({ problems: ["operationalIdentity"] });
    const participant = await provisioner.provision(
      email,
      "Synthetic diagnostics",
      hash,
    );
    await expect(
      provisioner.provision(email, "Synthetic duplicate", hash),
    ).rejects.toMatchObject({ problems: ["emailExists"] });
    expect(
      (
        await admin.query(
          "SELECT id FROM vintilha_identity.records WHERE model='user' AND lookup=$1",
          [email],
        )
      ).rowCount,
    ).toBe(1);
    expect(
      (
        await admin.query(
          "SELECT id FROM vintilha_identity.audit_events WHERE target_id=$1",
          [participant.userId],
        )
      ).rowCount,
    ).toBe(1);
    const existing = await admin.query(
      "SELECT user_id FROM vintilha_identity.access_accounts WHERE role='administrator'",
    );
    let ownAdministrator: string | undefined;
    try {
      if (!existing.rows.length)
        ownAdministrator = (
          await provisioner.provision(
            "diagnostic-admin@synthetic.invalid",
            "Synthetic diagnostics admin",
            hash,
            { role: "administrator", mustChangePassword: false },
          )
        ).userId;
      await expect(
        provisioner.provision(
          "diagnostic-second-admin@synthetic.invalid",
          "Synthetic second admin",
          hash,
          { role: "administrator", mustChangePassword: false },
        ),
      ).rejects.toMatchObject({ problems: ["administratorExists"] });
      expect(
        (
          await admin.query(
            "SELECT id FROM vintilha_identity.records WHERE model='user' AND lookup='diagnostic-second-admin@synthetic.invalid'",
          )
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await admin.query(
            "SELECT count(*)::int AS count FROM vintilha_identity.access_accounts WHERE role='administrator'",
          )
        ).rows[0].count,
      ).toBe(1);
    } finally {
      // Fixture-only cleanup in the isolated synthetic DB. Never remove a prior admin.
      if (ownAdministrator) {
        await migratorPool.query(
          "DELETE FROM vintilha_identity.audit_events WHERE target_id=$1",
          [ownAdministrator],
        );
        await removeAdministratorRow(ownAdministrator);
        await migratorPool.query(
          "DELETE FROM vintilha_identity.records WHERE owner_id=$1",
          [ownAdministrator],
        );
        await migratorPool.query(
          "DELETE FROM vintilha_identity.records WHERE model='user' AND id=$1",
          [ownAdministrator],
        );
      }
    }
  });
});

type Wrap = <R extends object>(repo: R) => R;
/** A card whose invoices, from 2026-11 on, owe `total` split in equal installments. */
async function cardOwing(
  app: { cards: Cards },
  session: string,
  total: string,
  installments: number,
) {
  const card = await app.cards.create(session, {
    nickname: "Cartão com fatura",
    institutionId: null,
    last4: null,
    product: "",
    closingDay: 10,
    dueDay: 20,
    creditLimit: null,
    payAccountId: null,
    currency: "BRL",
  });
  await app.cards.addCharge(session, card.id, {
    requestId: randomUUID(),
    details: {
      kind: "purchase",
      date: "2026-11-01",
      description: "Compra faturada",
      merchant: "",
      amount: total,
      installments,
      installmentNumber: null,
      firstCycle: "2026-11",
      categoryId: null,
      refundOf: null,
    },
  });
  return card;
}
describe("pending modules on real PostgreSQL", () => {
  const g = workspace.start().token,
    h = workspace.start().token;
  beforeAll(async () => {
    for (const token of [g, h]) {
      const context = await workspace.authorize(token, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
    }
  });
  const memoryStorage = () => {
    const objects = new Map<string, Uint8Array>();
    return {
      objects,
      put: async (key: string, body: Uint8Array) => {
        objects.set(key, body);
      },
      get: async (key: string) => objects.get(key)!,
      delete: async (key: string) => {
        objects.delete(key);
      },
    };
  };
  const build = (runtimePool: Pool = pool, wrap: Wrap = (repo) => repo) => {
    const database = new TenantDatabase(runtimePool, workspace);
    const enc = new TenantKeys(keys);
    const accountRepo = new PostgresAccounts(database);
    const ledgerRepo = wrap(new PostgresLedger(database, enc));
    const balanceRepo = wrap(new PostgresBalances(database, enc));
    const clock = () => "2026-11-10T12:00:00.000Z";
    const runtime = { id: nextEntityId, now: clock };
    const ledger = new Ledger(workspace, ledgerRepo, accountRepo, runtime);
    const reconciliations = new Reconciliations(
      workspace,
      ledgerRepo,
      balanceRepo,
      accountRepo,
      runtime,
    );
    const balances = new Balances(
      workspace,
      balanceRepo,
      ledgerRepo,
      accountRepo,
      clock,
      reconciliations,
    );
    const today = () => "2026-11-12";
    const cardRepo = wrap(new PostgresCards(database, enc));
    const cards = new Cards(workspace, cardRepo, ledgerRepo, accountRepo, {
      id: nextEntityId,
      today,
      now: clock,
    });
    const investmentRepo = wrap(new PostgresInvestments(database, enc));
    const investments = new Investments(
      workspace,
      investmentRepo,
      accountRepo,
      ledgerRepo,
      balances,
      cards,
      { id: nextEntityId, today, now: clock },
    );
    const planningRepo = wrap(new PostgresPlanning(database, enc));
    const planning = new Planning(
      workspace,
      planningRepo,
      ledgerRepo,
      accountRepo,
      cards,
      balances,
      { id: nextEntityId, today, now: clock },
    );
    const imports = new Imports(
      workspace,
      ledgerRepo,
      balanceRepo,
      accountRepo,
      cardRepo,
      investments,
      runtime,
    );
    const review = new Review(
      workspace,
      ledgerRepo,
      balances,
      imports,
      planning,
      runtime,
    );
    const sharingRepo = wrap(new PostgresSharing(database, enc));
    const reportsRepo = wrap(new PostgresReports(database, enc));
    const notificationsRepo = wrap(new PostgresNotifications(database, enc));
    const storage = memoryStorage();
    return {
      database,
      enc,
      ledgerRepo,
      repos: {
        balanceRepo,
        cardRepo,
        planningRepo,
        investmentRepo,
        sharingRepo,
        reportsRepo,
        notificationsRepo,
      },
      sync: new Sync(workspace, new PostgresSync(database, enc)),
      storage,
      accounts: new Accounts(workspace, accountRepo),
      ledger,
      balances,
      reconciliations,
      cards,
      investments,
      planning,
      imports,
      review,
      sharing: new Sharing(
        workspace,
        sharingRepo,
        ledgerRepo,
        ledger,
        nextEntityId,
      ),
      reports: new Reports(
        workspace,
        reportsRepo,
        {
          ledger,
          accounts: new Accounts(workspace, accountRepo),
          balances,
          cards,
          planning,
          investments,
        },
        { id: nextEntityId, now: clock, today },
      ),
      notifications: new Notifications(
        workspace,
        notificationsRepo,
        ledgerRepo,
        planning,
        review,
        { id: nextEntityId, now: clock, today },
      ),
      attachments: new Attachments(
        workspace,
        ledgerRepo,
        storage,
        new TenantObjectCipher(database, enc),
        runtime,
      ),
      tokens: new ApiTokens(
        workspace,
        new PostgresTokens(database, enc),
        opaqueTokens,
        runtime,
      ),
      fullExport: new FullExport(
        workspace,
        {
          accounts: accountRepo,
          ledger: ledgerRepo,
          balances: balanceRepo,
          cards: cardRepo,
          planning: planningRepo,
          investments: investmentRepo,
          sharing: sharingRepo,
          reports: reportsRepo,
          notifications: notificationsRepo,
        },
        clock,
      ),
    };
  };
  const entry = (
    accountId: string,
    overrides: Record<string, unknown> = {},
  ) => ({
    kind: "expense",
    amount: "1234.56",
    currency: "BRL",
    accountId,
    destinationAccountId: null,
    date: "2026-11-02",
    destinationDate: null,
    description: "Compra sintética",
    payee: "Loja inventada",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
    ...overrides,
  });
  const rowText = async (table: string, id: string) =>
    String(
      (
        await admin.query(
          `SELECT row_to_json(r)::text AS row FROM vintilha.${table} r WHERE id = $1`,
          [id],
        )
      ).rows[0]?.row,
    );

  it("keeps every new table under forced RLS with no DELETE for runtime roles", async () => {
    const tables = [
      "ledger_rules",
      "ledger_views",
      "ledger_batches",
      "fx_rates",
      "reconciliations",
      "import_batches",
      "review_dismissals",
      "attachments",
      "card_obligations",
      "planning_envelopes",
      "invest_operations",
      "invest_events",
      "shared_expenses",
      "personal_obligations",
      "notifications",
      "notification_preferences",
      "report_versions",
      "report_schedules",
      "period_closings",
      "api_tokens",
      "sync_changes",
      "sync_cursors",
    ];
    for (const table of tables) {
      const { rows } = await admin.query(
        `SELECT relrowsecurity AND relforcerowsecurity AS forced,
           has_table_privilege('vintilha_web', oid, 'DELETE') AS web_delete,
           has_table_privilege('vintilha_worker', oid, 'DELETE') AS worker_delete,
           has_table_privilege('vintilha_web', oid, 'TRUNCATE') AS web_truncate
         FROM pg_class WHERE oid = $1::regclass`,
        [`vintilha.${table}`],
      );
      expect(rows[0], table).toEqual({
        forced: true,
        web_delete: false,
        worker_delete: false,
        web_truncate: false,
      });
    }
  });

  it("removes an entry as a tombstone: gone from reads, still in the table, value still sealed", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const created = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id),
    });
    await app.ledger.remove(g, created.id, { version: created.version });
    await expect(app.ledger.get(g, created.id)).rejects.toMatchObject({
      code: "notFound",
    });
    const row = await rowText("ledger_entries", created.id);
    expect(row).toContain("deletedAt");
    expect(row).not.toContain("1234.56");
    // A later write of this tenant still loads and saves cleanly around the tombstone.
    await expect(
      app.ledger.create(g, {
        requestId: randomUUID(),
        details: entry(account.id),
      }),
    ).resolves.toBeTruthy();
  });

  it("undoes a removal with everything the entry carried, once, only for its tenant and visible to sync", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const label = (type: "category" | "tag") =>
      app.ledger.saveLabel(g, {
        name: `Rótulo sintético ${randomUUID()}`,
        type,
        parentId: null,
      });
    const [home, tag] = [await label("category"), await label("tag")];
    const created = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id, {
        tagIds: [tag.id],
        splits: [
          { categoryId: home.id, amount: "1000.00", note: "" },
          { categoryId: null, amount: "234.56", note: "" },
        ],
      }),
    });
    const receipt = (name: string) =>
      app.attachments.upload(g, created.id, {
        name,
        type: "application/pdf",
        bytes: new Uint8Array(Buffer.from("%PDF-1.4 sintético")),
      });
    const kept = await receipt("fica.pdf");
    const discarded = await receipt("sai.pdf");
    await app.attachments.remove(g, discarded.id);
    await app.balances.setReference(g, account.id, {
      version: null,
      date: "2026-11-01",
      amount: "0",
      note: "",
    });
    // Conferred by a closed period, which the undo has to give back too.
    const started = await app.reconciliations.start(g, {
      requestId: randomUUID(),
      accountId: account.id,
      from: "2026-11-01",
      to: "2026-11-05",
      statementBalance: "-1234.56",
    });
    const open = await app.reconciliations.get(g, started.id);
    await app.reconciliations.close(g, started.id, { version: open.version });
    const before = await app.ledger.get(g, created.id);
    expect(before.reconciliationId).toBe(started.id);
    const context = await workspace.authorize(g, "accounts:read");
    const cursor = async () =>
      Number(
        (
          await admin.query(
            "SELECT coalesce(max(seq), 0) AS seq FROM vintilha.sync_changes WHERE tenant_id = $1",
            [context.tenantId],
          )
        ).rows[0].seq,
      );
    const since = await cursor();
    const { version } = before;
    await app.ledger.remove(g, created.id, {
      version,
      confirmReconciled: true,
    });
    await expect(
      app.ledger.restore(h, created.id, { version }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      app.ledger.restore(g, created.id, { version: version + 1 }),
    ).rejects.toMatchObject({ code: "conflict" });
    const restored = await app.ledger.restore(g, created.id, { version });
    expect(restored).toEqual({ ...before, version: version + 2 });
    expect(await app.ledger.restore(g, created.id, { version })).toEqual(
      restored,
    );
    // Read back from the table: opened with the new version and with no tombstone mark.
    expect(await app.ledger.get(g, created.id)).toEqual(restored);
    const row = await rowText("ledger_entries", created.id);
    expect(row).not.toContain("deletedAt");
    expect(row).not.toContain("1234.56");
    const { bytes } = await app.attachments.download(g, kept.id);
    expect(Buffer.from(bytes).toString()).toContain("sintético");
    await expect(
      app.attachments.download(g, discarded.id),
    ).rejects.toMatchObject({ code: "notFound" });
    const page = await app.sync.changes(g, { since, limit: 50 });
    if (page.reset) throw new Error("unexpected reset");
    const mine = page.changes.filter((change) => change.id === created.id);
    // Two ahead of the removed version: a browser that saw the removal accepts it back.
    expect(mine.at(-1)).toMatchObject({
      op: "upsert",
      version: version + 2,
      entity: { id: created.id, amount: "1234.56", version: version + 2 },
    });
  });

  it("does not rewrite or version entries that an unrelated write did not change", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const created = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id),
    });
    const stored = async () =>
      (
        await admin.query(
          "SELECT version, secret FROM vintilha.ledger_entries WHERE id = $1",
          [created.id],
        )
      ).rows[0];
    const before = await stored();
    await app.ledger.saveView(g, {
      name: `Visão sintética ${randomUUID()}`,
      filters: { accountId: account.id },
    });
    await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id),
    });
    // Same version and same ciphertext: jsonb's key order must not count as a change.
    expect(await stored()).toEqual(before);
    await expect(
      app.ledger.remove(g, created.id, { version: created.version }),
    ).resolves.toEqual({ id: created.id });
  });

  it("keeps the category of a part readable and only its value sealed (D-36)", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const home = await app.ledger.saveLabel(g, {
      name: "Casa sintética",
      type: "category",
      parentId: null,
    });
    const fun = await app.ledger.saveLabel(g, {
      name: "Lazer sintético",
      type: "category",
      parentId: null,
    });
    const created = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id, {
        amount: "777.77",
        splits: [
          { categoryId: home.id, amount: "700.70", note: "Parte um" },
          { categoryId: fun.id, amount: "77.07", note: "" },
        ],
      }),
    });
    const row = await rowText("ledger_entries", created.id);
    expect(row).toContain(home.id);
    expect(row).toContain("Parte um");
    expect(row).not.toContain("700.70");
    expect(row).not.toContain("777.77");
    const again = await app.ledger.get(g, created.id);
    expect(again.splits?.map((part) => part.amount)).toEqual([
      "700.70",
      "77.07",
    ]);
  });

  it("conciliates: compares, previews, adjusts, protects, and keeps the bank figure sealed", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    await app.balances.setReference(g, account.id, {
      version: null,
      date: "2026-10-01",
      amount: "1000.00",
      note: "",
    });
    const spent = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id, { amount: "100.00", date: "2026-10-05" }),
    });
    const started = await app.reconciliations.start(g, {
      requestId: randomUUID(),
      accountId: account.id,
      from: "2026-10-01",
      to: "2026-10-31",
      statementBalance: "850.25",
      note: "",
    });
    expect(await rowText("reconciliations", started.id)).not.toContain(
      "850.25",
    );
    const detail = await app.reconciliations.get(g, started.id);
    expect(detail).toMatchObject({
      calculated: "900.00",
      difference: "-49.75",
      canClose: false,
    });
    await expect(
      app.reconciliations.close(g, started.id, { version: detail.version }),
    ).rejects.toMatchObject({ code: "conflict" });
    const summary = await app.balances.summary(g, account.id);
    expect(summary.balance).toBe("900.00");
    expect(summary.statement).toMatchObject({ difference: "-49.75" });
    const preview = await app.reconciliations.adjustmentPreview(g, started.id);
    expect(preview).toMatchObject({
      direction: "out",
      amount: "49.75",
      balanceAfter: "850.25",
    });
    const { entry: adjustment } = await app.reconciliations.adjust(
      g,
      started.id,
      {
        version: detail.version,
        justification: "Tarifa não lançada, sintética",
      },
    );
    expect(adjustment).toMatchObject({ kind: "adjustment", direction: "out" });
    expect(adjustment.origin.type).toBe("reconciliation");
    const ready = await app.reconciliations.get(g, started.id);
    expect(ready.canClose).toBe(true);
    await app.reconciliations.close(g, started.id, { version: ready.version });
    // Conciliated records ask for confirmation, and the edit leaves the conciliation.
    const protectedEntry = await app.ledger.get(g, spent.id);
    await expect(
      app.ledger.remove(g, spent.id, { version: protectedEntry.version }),
    ).rejects.toMatchObject({ code: "conflict" });
    const edited = await app.ledger.update(g, spent.id, {
      version: protectedEntry.version,
      confirmReconciled: true,
      details: entry(account.id, { amount: "90.00", date: "2026-10-05" }),
    });
    expect(edited.reconciliationId).toBeNull();
    const after = await app.balances.summary(g, account.id);
    expect(after.statement?.difference).toBe("-10.00");
  });

  it("imports without duplicating on repeat, keeps rejected lines and seals their content", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const file = {
      format: "csv",
      fileName: "extrato.csv",
      target: { type: "account", id: account.id },
      content:
        "Data;Descricao;Valor\n01/10/2026;Café sintético;-12,34\n01/10/2026;Café sintético;-12,34\nquebrada;Linha ruim;-1,00\n",
      options: {
        hasHeader: true,
        dateFormat: "dd/mm/yyyy",
        decimalSeparator: ",",
        mapping: { date: 0, description: 1, amount: 2 },
      },
    };
    const preview = await app.imports.preview(g, file);
    expect(preview.counts).toMatchObject({ new: 2, rejected: 1, duplicate: 0 });
    const first = await app.imports.commit(g, {
      ...file,
      requestId: randomUUID(),
    });
    expect(first.counts).toMatchObject({ imported: 2, rejected: 1 });
    expect(await rowText("import_batches", first.id)).not.toContain("12.34");
    // The next file of this account starts from these choices, in this person's space only.
    expect(await app.imports.layouts(g)).toContainEqual(
      expect.objectContaining({
        target: { type: "account", id: account.id },
        options: expect.objectContaining({
          layout: { header: ["data", "descricao", "valor"], width: 3 },
        }),
      }),
    );
    expect(JSON.stringify(await app.imports.layouts(h))).not.toContain(
      account.id,
    );
    const second = await app.imports.commit(g, {
      ...file,
      requestId: randomUUID(),
    });
    expect(second.counts).toMatchObject({
      imported: 0,
      duplicate: 2,
      rejected: 1,
    });
    const fixed = await app.imports.reprocess(g, first.id, {
      corrections: [
        {
          line: 4,
          date: "2026-10-02",
          amount: "-1,00",
          description: "Linha corrigida",
        },
      ],
    });
    expect(fixed.counts).toMatchObject({ imported: 3, rejected: 0 });
    const listed = await app.ledger.query(g, { accountId: account.id });
    expect(
      listed.entries.filter((e) => e.origin.type === "import"),
    ).toHaveLength(3);
  });

  it("imports the largest file the product accepts, sealed in parts that cannot be dropped or reordered", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const lines = Array.from(
      { length: 5000 },
      (_, index) =>
        `${String((index % 28) + 1).padStart(2, "0")}/0${(index % 9) + 1}/2025;Compra sintética numero ${index} no comercio de exemplo;-${index + 1},07`,
    );
    const file = {
      format: "csv",
      fileName: "ano.csv",
      target: { type: "account", id: account.id },
      content: ["Data;Descricao;Valor", ...lines].join("\n"),
      options: {
        hasHeader: true,
        dateFormat: "dd/mm/yyyy",
        decimalSeparator: ",",
        mapping: { date: 0, description: 1, amount: 2 },
      },
    };
    const done = await app.imports.commit(g, {
      ...file,
      requestId: randomUUID(),
    });
    expect(done.counts).toMatchObject({ imported: 5000, rejected: 0 });
    const batch = await app.imports.get(g, done.id);
    expect(batch.rows).toHaveLength(5000);
    expect(batch.rows[4999]).toMatchObject({ amount: "-5000.07" });
    // Rows written together keep each one its own value, account, version and place in the log.
    const { entries } = await app.ledgerRepo.readLedger(
      await workspace.authorize(g, "ledger:read"),
    );
    const imported = entries.filter((item) => item.accountId === account.id);
    expect(imported).toHaveLength(5000);
    expect(
      imported.every(
        (item) =>
          item.version === 1 &&
          item.amount === `${Number(item.description.split(" ")[3]) + 1}.07`,
      ),
    ).toBe(true);
    const logged = await admin.query(
      "SELECT count(*)::int AS count FROM vintilha.sync_changes c JOIN vintilha.ledger_entries e ON e.tenant_id = c.tenant_id AND e.id = c.entity_id AND e.version = c.version WHERE e.account_id = $1 AND c.op = 'upsert'",
      [account.id],
    );
    expect(logged.rows[0].count).toBe(5000);
    const again = await app.imports.preview(g, file);
    expect(again.counts).toMatchObject({ new: 0, duplicate: 5000 });

    const { rows } = await admin.query(
      "SELECT secret FROM vintilha.import_batches WHERE id = $1",
      [done.id],
    );
    const sealed = String(rows[0].secret);
    const { parts } = JSON.parse(sealed) as { parts: string[] };
    expect(parts.length).toBeGreaterThan(1);
    expect(sealed).not.toContain("5000.07");
    const write = (value: string) =>
      admin.query(
        "UPDATE vintilha.import_batches SET secret = $1 WHERE id = $2",
        [value, done.id],
      );
    for (const altered of [
      parts.slice(0, -1),
      [parts[1], parts[0], ...parts.slice(2)],
      [parts[0], parts[0], ...parts.slice(2)],
      [],
    ]) {
      await write(JSON.stringify({ parts: altered }));
      await expect(app.imports.get(g, done.id)).rejects.toThrow(
        "Protection integrity",
      );
    }
    await write(sealed);
    expect((await app.imports.get(g, done.id)).rows).toHaveLength(5000);
  }, 60_000);

  it("corrects card charges, finances an invoice and imports a statement once", async () => {
    const app = build();
    const card = await app.cards.create(g, {
      nickname: "Cartão sintético",
      institutionId: null,
      last4: null,
      product: "",
      closingDay: 10,
      dueDay: 20,
      creditLimit: null,
      payAccountId: null,
      currency: "BRL",
    });
    const charge = await app.cards.addCharge(g, card.id, {
      requestId: randomUUID(),
      details: {
        kind: "purchase",
        date: "2026-09-05",
        description: "Compra sintética",
        merchant: "Loja",
        amount: "4321.09",
        installments: 1,
        installmentNumber: null,
        firstCycle: "2026-09",
        categoryId: null,
        refundOf: null,
      },
    });
    const obligation = await app.cards.addObligation(g, card.id, {
      requestId: randomUUID(),
      type: "invoice-installment",
      cycle: "2026-09",
      financedAmount: "4000.00",
      installments: 2,
      installmentAmount: "2100.00",
      firstCycle: "2026-10",
      note: "Parcelamento sintético",
    });
    expect(await rowText("card_obligations", obligation.id)).not.toContain(
      "2100.00",
    );
    const { invoices } = await app.cards.invoices(g, card.id);
    expect(invoices.find((i) => i.cycle === "2026-09")?.outstanding).toBe(
      "321.09",
    );
    expect(invoices.find((i) => i.cycle === "2026-11")?.total).toBe("2100.00");
    await app.cards.removeCharge(g, card.id, charge.id, {
      version: charge.version,
    });
    expect(await rowText("card_charges", charge.id)).toContain("deletedAt");
    const lines = {
      format: "csv",
      fileName: "fatura.csv",
      target: { type: "card", id: card.id, cycle: "2026-11" },
      content:
        "D;H;V\n01/11/2026;LOJA PARC 02/06;50,00\n02/11/2026;Estorno;-10,00\n",
      options: {
        hasHeader: true,
        dateFormat: "dd/mm/yyyy",
        decimalSeparator: ",",
        invertSign: true,
        mapping: { date: 0, description: 1, amount: 2 },
      },
    };
    const first = await app.imports.commit(g, {
      ...lines,
      requestId: randomUUID(),
    });
    expect(first.counts.imported).toBe(2);
    const second = await app.imports.commit(g, {
      ...lines,
      requestId: randomUUID(),
    });
    expect(second.counts).toMatchObject({ imported: 0, duplicate: 2 });
    const after = await app.cards.invoices(g, card.id);
    const imported = after.charges.filter((item) => item.externalId);
    expect(imported.map((item) => item.installmentNumber).sort()).toEqual([
      2,
      null,
    ]);
  });

  it("finds active tickers by readable metadata in the authorized workspace only", async () => {
    const app = build();
    const repository = new PostgresInvestments(
      new TenantDatabase(pool, workspace),
      new TenantKeys(keys),
    );
    const asset = {
      name: "Ação sintética",
      ticker: "VNTL3",
      assetClass: "stock",
      listed: true,
      currency: "BRL",
    };
    const archived = await app.investments.createAsset(g, asset);
    await app.investments.changeAsset(g, archived.id, {
      action: "archive",
      version: archived.version,
      archived: true,
    });
    const reader = await workspace.authorize(g, "investments:read");
    await expect(
      repository.activeTickerIds(reader, [asset.ticker]),
    ).resolves.toEqual(new Map());
    const mine = await app.investments.createAsset(g, asset);
    const theirs = await app.investments.createAsset(h, asset);
    await expect(
      repository.activeTickerIds(reader, [asset.ticker, "MISSING3"]),
    ).resolves.toEqual(new Map([[asset.ticker, mine.id]]));
    const otherReader = await workspace.authorize(h, "investments:read");
    await expect(
      repository.activeTickerIds(otherReader, [asset.ticker]),
    ).resolves.toEqual(new Map([[asset.ticker, theirs.id]]));
  });

  it("derives positions from sealed operations and reaches shared expenses, reports and alerts", async () => {
    const app = build();
    const broker = await app.accounts.create(
      g,
      { ...details, type: "investment" },
      randomUUID(),
    );
    const asset = await app.investments.createAsset(g, {
      name: "Ativo sintético",
      ticker: "SINT3",
      assetClass: "stock",
      listed: true,
      currency: "BRL",
    });
    await app.investments.addQuote(g, {
      assetId: asset.id,
      date: "2026-11-01",
      price: "20.00",
      nature: "manual",
      source: "Sintética",
    });
    const operation = await app.investments.addOperation(g, {
      assetId: asset.id,
      accountId: broker.id,
      type: "buy",
      date: "2026-10-01",
      quantity: "7777",
      unitPrice: "10.00",
      costs: "5.00",
      note: "",
    });
    expect(await rowText("invest_operations", operation.id)).not.toContain(
      "7777",
    );
    await expect(
      app.investments.addOperation(g, {
        assetId: asset.id,
        accountId: broker.id,
        type: "sell",
        date: "2026-10-02",
        quantity: "9999",
        unitPrice: "10.00",
        costs: "0.00",
        note: "",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    // A buy typed by its traded total seals that total too, and records the derived price as
    // a manual quote in the tenant, under the same RLS as the other quotes.
    const byTotal = await app.investments.addOperation(g, {
      assetId: asset.id,
      accountId: broker.id,
      type: "buy",
      date: "2026-10-03",
      quantity: "3",
      unitPrice: null,
      grossTotal: "86420.13",
      costs: "1.00",
      note: "",
      recordQuote: true,
    });
    expect(byTotal.unitPrice).toBe("28806.71");
    expect(byTotal.quote).toMatchObject({ outcome: "recorded" });
    const sealed = await rowText("invest_operations", byTotal.id);
    expect(sealed).not.toContain("86420.13");
    expect(sealed).not.toContain("28806.71");
    expect(
      (await app.investments.operations(g, asset.id)).find(
        (item) => item.id === byTotal.id,
      ),
    ).toMatchObject({ grossTotal: "86420.13", total: "86421.13" });
    expect(
      (await app.investments.asset(g, asset.id)).quotes.find(
        (q) => q.date === "2026-10-03",
      ),
    ).toMatchObject({
      price: "28806.71",
      nature: "manual",
      source: "operation",
    });
    await app.investments.removeOperation(g, byTotal.id);
    const portfolio = await app.investments.portfolio(g, {
      date: "2026-11-02",
    });
    expect(portfolio.holdings[0]).toMatchObject({
      quantity: "7777",
      value: "155540.00",
    });
    const shared = await app.sharing.create(g, {
      requestId: randomUUID(),
      entryId: null,
      description: "Jantar sintético",
      date: "2026-11-01",
      total: "98.76",
      method: "equal",
      paidBy: "__me__",
      participants: [
        { person: "__me__", value: null },
        { person: "Pessoa Sintética", value: null },
      ],
    });
    expect(await rowText("shared_expenses", shared.id)).not.toContain("98.76");
    expect(await rowText("shared_expenses", shared.id)).toContain(
      "Pessoa Sintética",
    );
    const version = await app.reports.saveVersion(g, {
      type: "summary",
      from: "2026-10-01",
      to: "2026-11-30",
    });
    expect(version.number).toBe(1);
    const center = await app.notifications.center(g);
    expect(center.unread).toBeGreaterThanOrEqual(0);
    await expect(app.notifications.unread(g)).resolves.toBe(center.unread);
    const exported = await app.fullExport.build(g);
    expect(exported.operations.some((item) => item.id === operation.id)).toBe(
      true,
    );
    expect(exported.sharedExpenses.some((item) => item.id === shared.id)).toBe(
      true,
    );
    expect(JSON.stringify(exported)).not.toContain('"hash"');
    // The trade and the transfer that pays for it are one write, refused or saved together.
    const cash = await app.accounts.create(g, details, randomUUID());
    const paid = {
      assetId: asset.id,
      accountId: broker.id,
      type: "buy",
      date: "2026-11-02",
      quantity: "2",
      unitPrice: "20",
      costs: "1",
      note: "",
      cashAccountId: cash.id,
    };
    const trade = await app.investments.addOperation(g, paid);
    expect(await app.ledger.get(g, trade.cashEntryId!)).toMatchObject({
      kind: "transfer",
      amount: "41.00",
      accountId: cash.id,
      destinationAccountId: broker.id,
    });
    const before = (await app.ledger.query(g)).entries.length;
    await expect(
      app.investments.addOperation(g, {
        ...paid,
        type: "sell",
        quantity: "9999999",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(app.investments.addOperation(h, paid)).rejects.toMatchObject({
      code: "notFound",
    });
    expect((await app.ledger.query(g)).entries).toHaveLength(before);
  });

  it("isolates the new collections between tenants", async () => {
    const app = build();
    expect(await app.reconciliations.list(h)).toEqual([]);
    expect(await app.imports.list(h)).toEqual([]);
    expect(await app.ledger.rules(h)).toEqual([]);
    expect((await app.sharing.overview(h)).expenses).toEqual([]);
    expect(await app.reports.versions(h)).toEqual([]);
    expect(await app.investments.operations(h)).toEqual([]);
    const target = (await app.reconciliations.list(g))[0]!;
    await expect(app.reconciliations.get(h, target.id)).rejects.toMatchObject({
      code: "notFound",
    });
  });

  it("persists direct obligations separately and settles both directions atomically without changing income or expenses", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const foreignAccount = await app.accounts.create(h, details, randomUUID());
    await app.balances.setReference(g, account.id, {
      version: null,
      date: "2026-11-01",
      amount: "0.00",
      note: "",
    });
    const before = (await app.ledger.query(g, {})).totals;
    const requestId = randomUUID();
    const input = {
      requestId,
      debtor: "Pessoa avulsa sintética",
      creditor: "__me__",
      amount: "9876.54",
      date: "2026-11-04",
      description: "Obrigação sintética independente",
    };
    const obligation = await app.sharing.createObligation(g, input);
    expect(
      (await build().sharing.overview(g)).obligations.find(
        (item) => item.id === obligation.id,
      ),
    ).toMatchObject({
      debtor: input.debtor,
      creditor: input.creditor,
      amount: input.amount,
      open: "9876.54",
    });
    expect(
      (await app.sharing.overview(g)).expenses.some(
        (item) => item.id === obligation.id,
      ),
    ).toBe(false);
    expect((await app.ledger.query(g, {})).totals).toEqual(before);
    const payment = (amount: string, accountId = account.id) => ({
      requestId: randomUUID(),
      person: input.debtor,
      amount,
      accountId,
      date: "2026-11-04",
    });
    await expect(
      app.sharing.settle(h, obligation.id, payment("1", foreignAccount.id)),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      app.sharing.settle(g, obligation.id, payment("1", foreignAccount.id)),
    ).rejects.toMatchObject({ code: "notFound" });
    const part = payment("1234.56");
    const settled = await app.sharing.settle(g, obligation.id, part);
    await expect(app.sharing.settle(g, obligation.id, part)).resolves.toEqual(
      settled,
    );
    const concurrent = await Promise.allSettled([
      app.sharing.settle(g, obligation.id, payment("8000")),
      build().sharing.settle(g, obligation.id, payment("8000")),
    ]);
    expect(
      concurrent.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      concurrent.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    expect(
      (await app.sharing.overview(g)).obligations.find(
        (item) => item.id === obligation.id,
      )?.open,
    ).toBe("641.98");
    await app.sharing.settle(g, obligation.id, payment("641.98"));
    const outgoing = await app.sharing.createObligation(g, {
      ...input,
      requestId: randomUUID(),
      debtor: "__me__",
      creditor: "Credor sintético",
      amount: "75.00",
    });
    const paid = await app.sharing.settle(g, outgoing.id, {
      ...payment("25"),
      person: "Credor sintético",
    });
    const cash = await app.ledger.get(g, paid.entryId);
    expect(cash).toMatchObject({
      kind: "reimbursement",
      direction: "out",
      accountId: account.id,
      amount: "25.00",
    });
    expect(
      (await app.sharing.overview(g)).balances.find(
        (item) => item.person === "Credor sintético",
      )?.balance,
    ).toBe("-50.00");
    expect(
      (await app.sharing.overview(g)).obligations.find(
        (item) => item.id === obligation.id,
      )?.open,
    ).toBe("0.00");
    expect((await app.ledger.query(g, {})).totals).toMatchObject({
      income: before?.income,
      expense: before?.expense,
      result: before?.result,
    });
    expect((await app.balances.summary(g, account.id)).balance).toBe("9851.54");
    const atomicRepository = new PostgresSharing(
      new TenantDatabase(pool, workspace),
      new TenantKeys(keys),
    );
    await expect(
      atomicRepository.changeWithLedger(
        await workspace.authorize(g, "sharing:write"),
        await workspace.authorize(h, "ledger:write"),
        () => null,
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      atomicRepository.changeWithLedger(
        await workspace.authorize(g, "sharing:write"),
        await workspace.authorize(g, "ledger:read"),
        () => null,
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    const row = (
      await admin.query(
        "SELECT data, secret FROM vintilha.personal_obligations WHERE id=$1",
        [obligation.id],
      )
    ).rows[0];
    expect(JSON.stringify(row)).not.toContain("9876.54");
    expect(JSON.stringify(row)).not.toContain("1234.56");
    expect(row.data).toMatchObject({
      debtor: input.debtor,
      creditor: input.creditor,
      date: input.date,
      description: input.description,
    });
    expect(row.data.settlements[0]).toMatchObject({
      person: input.debtor,
      date: input.date,
      entryId: settled.entryId,
    });
    expect(row.data.settlements[0]).not.toHaveProperty("amount");
    expect(
      (await app.fullExport.build(g)).personalObligations.some(
        (item) => item.id === obligation.id,
      ),
    ).toBe(true);
    expect((await app.sharing.overview(h)).obligations).toEqual([]);
    for (const runtime of [pool, workerPool]) {
      expect(
        (await runtime.query("SELECT * FROM vintilha.personal_obligations"))
          .rows,
      ).toEqual([]);
      const client = await runtime.connect();
      try {
        await client.query("BEGIN");
        const scope = await workspace.authorize(h, "sharing:read");
        await client.query("SELECT set_config('vintilha.tenant_id',$1,true)", [
          scope.tenantId,
        ]);
        expect(
          (await client.query("SELECT * FROM vintilha.personal_obligations"))
            .rows,
        ).toEqual([]);
      } finally {
        await client.query("ROLLBACK");
        client.release();
      }
    }
  });

  it("preserves legacy split settlements while separating payment metadata from encrypted values", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const entry = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: {
        kind: "reimbursement",
        direction: "in",
        amount: "20",
        currency: "BRL",
        accountId: account.id,
        destinationAccountId: null,
        date: "2026-11-04",
        destinationDate: null,
        description: "Acerto antigo sintético",
        payee: "Pessoa antiga sintética",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      },
    });
    const legacy = new PostgresStateStore<{ expenses: SharedExpense[] }>(
      new TenantDatabase(pool, workspace),
      new TenantKeys(keys),
      {
        expenses: {
          table: "shared_expenses",
          purpose: "shared-expense",
          secret: ["total", "shares", "settlements"],
          softDelete: true,
        },
      },
      { read: "sharing:read", write: "sharing:write" },
      "sharing",
    );
    const id = randomUUID();
    await legacy.change(
      await workspace.authorize(g, "sharing:write"),
      (state) =>
        state.expenses.push({
          id,
          version: 0,
          entryId: null,
          description: "Divisão antiga sintética",
          date: "2026-11-04",
          total: "100.00",
          method: "equal",
          paidBy: "__me__",
          people: ["__me__", "Pessoa antiga sintética"],
          shares: { __me__: "50.00", "Pessoa antiga sintética": "50.00" },
          settlements: [
            {
              id: randomUUID(),
              person: "Pessoa antiga sintética",
              amount: "20.00",
              date: "2026-11-04",
              entryId: entry.id,
            },
          ],
        }),
    );
    expect(
      (await app.sharing.overview(g)).expenses.find((item) => item.id === id)
        ?.open,
    ).toEqual([{ person: "Pessoa antiga sintética", amount: "30.00" }]);
    await app.sharing.settle(g, id, {
      requestId: randomUUID(),
      person: "Pessoa antiga sintética",
      amount: "10",
      date: "2026-11-04",
      accountId: account.id,
    });
    expect(
      (await build().sharing.overview(g)).expenses.find(
        (item) => item.id === id,
      ),
    ).toMatchObject({
      disbursed: "100.00",
      myShare: "50.00",
      open: [{ person: "Pessoa antiga sintética", amount: "20.00" }],
      settlements: [
        { entryId: entry.id, amount: "20.00" },
        { amount: "10.00" },
      ],
    });
    const stored = (
      await admin.query(
        "SELECT data FROM vintilha.shared_expenses WHERE id=$1",
        [id],
      )
    ).rows[0].data;
    expect(stored.settlements[0]).toMatchObject({
      person: "Pessoa antiga sintética",
      date: "2026-11-04",
      entryId: entry.id,
    });
    expect(stored.settlements[0]).not.toHaveProperty("amount");
    expect(stored).not.toHaveProperty("settlementAmounts");
  });

  it("rolls back a reimbursement when saving the obligation fails", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const obligation = await app.sharing.createObligation(g, {
      requestId: randomUUID(),
      debtor: "Falha sintética",
      creditor: "__me__",
      amount: "100",
      date: "2026-11-04",
      description: "Teste atômico sintético",
    });
    const before = (await app.ledger.query(g, {})).entries.map(
      (item) => item.id,
    );
    await admin.query(
      `CREATE FUNCTION vintilha.reject_synthetic_obligation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = '${obligation.id}'::uuid THEN RAISE EXCEPTION 'synthetic failure'; END IF; RETURN NEW; END $$`,
    );
    await admin.query(
      "CREATE TRIGGER reject_synthetic_obligation BEFORE UPDATE ON vintilha.personal_obligations FOR EACH ROW EXECUTE FUNCTION vintilha.reject_synthetic_obligation()",
    );
    try {
      await expect(
        app.sharing.settle(g, obligation.id, {
          requestId: randomUUID(),
          person: "Falha sintética",
          amount: "20",
          date: "2026-11-04",
          accountId: account.id,
        }),
      ).rejects.toThrow("Persistence unavailable");
      expect(
        (await app.ledger.query(g, {})).entries.map((item) => item.id),
      ).toEqual(before);
      expect(
        (await app.sharing.overview(g)).obligations.find(
          (item) => item.id === obligation.id,
        ),
      ).toMatchObject({ open: "100.00", settlements: [] });
    } finally {
      await admin.query(
        "DROP TRIGGER reject_synthetic_obligation ON vintilha.personal_obligations",
      );
      await admin.query("DROP FUNCTION vintilha.reject_synthetic_obligation()");
    }
  });

  it("seals attachment files under the tenant and binds them to the attachment", async () => {
    const app = build();
    const account = await app.accounts.create(g, details, randomUUID());
    const created = await app.ledger.create(g, {
      requestId: randomUUID(),
      details: entry(account.id),
    });
    const secret = "%PDF-1.4 conteúdo sintético sensível";
    const attachment = await app.attachments.upload(g, created.id, {
      name: "comprovante.pdf",
      type: "application/pdf",
      bytes: new Uint8Array(Buffer.from(secret)),
    });
    const stored = app.storage.objects.get(attachment.objectKey)!;
    expect(Buffer.from(stored).toString()).not.toContain("sensível");
    const context = await workspace.authorize(g, "accounts:read");
    expect(attachment.objectKey).toContain(context.tenantId);
    const { bytes } = await app.attachments.download(g, attachment.id);
    expect(Buffer.from(bytes).toString()).toBe(secret);
    await expect(
      app.attachments.download(h, attachment.id),
    ).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      app.attachments.upload(g, created.id, {
        name: "falso.pdf",
        type: "application/pdf",
        bytes: new Uint8Array(Buffer.from("not a pdf")),
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await app.attachments.remove(g, attachment.id);
    expect(app.storage.objects.has(attachment.objectKey)).toBe(false);
  });

  it("verifies API tokens against the tenant they name, and revocation takes effect", async () => {
    const app = build();
    const verifier = new TokenVerifier(pool);
    const { token, record } = await app.tokens.create(g, {
      name: "Token sintético",
      scopes: ["accounts"],
      expiresAt: null,
    });
    expect(await rowText("api_tokens", record.id)).not.toContain(token);
    const context = await workspace.authorize(g, "accounts:read");
    await expect(verifier.verify(token)).resolves.toEqual({
      userId: context.actorId,
      tenantId: context.tenantId,
      scopes: ["accounts"],
    });
    await expect(
      verifier.verify(`${token.slice(0, -2)}xx`),
    ).resolves.toBeNull();
    const other = await workspace.authorize(h, "accounts:read");
    const moved = token.replace(
      context.tenantId.replaceAll("-", ""),
      other.tenantId.replaceAll("-", ""),
    );
    await expect(verifier.verify(moved)).resolves.toBeNull();
    await app.tokens.revoke(g, record.id);
    await expect(verifier.verify(token)).resolves.toBeNull();
    expect((await app.tokens.list(g))[0]).not.toHaveProperty("hash");
  });

  describe("sync change log", () => {
    const s = workspace.start().token,
      t = workspace.start().token;
    const tenantOf = async (token: string) =>
      (await workspace.authorize(token, "accounts:read")).tenantId;
    beforeAll(async () => {
      for (const token of [s, t]) {
        const context = await workspace.authorize(token, "accounts:read");
        await admin.query(
          "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
          [context.tenantId, context.actorId],
        );
      }
    });
    const cursorOf = async (tenantId: string) =>
      Number(
        (
          await admin.query(
            "SELECT seq FROM vintilha.sync_cursors WHERE tenant_id=$1",
            [tenantId],
          )
        ).rows[0]?.seq ?? 0,
      );
    const changesOf = async (tenantId: string, after = 0) =>
      (
        await admin.query(
          `SELECT seq::int AS seq, collection, entity_id::text AS id, version, op
             FROM vintilha.sync_changes WHERE tenant_id=$1 AND seq > $2 ORDER BY seq`,
          [tenantId, after],
        )
      ).rows as {
        seq: number;
        collection: string;
        id: string;
        version: number;
        op: string;
      }[];
    const versionOf = async (table: string, id: string) =>
      Number(
        (
          await admin.query(
            `SELECT version FROM vintilha.${table} WHERE id=$1`,
            [id],
          )
        ).rows[0]?.version,
      );

    it("logs exactly the committed entities of each repository, with their stored versions", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const start = await cursorOf(tenantId);
      const requestId = randomUUID();
      const account = await app.accounts.create(s, details, requestId);
      // An idempotent replay changes nothing and logs nothing.
      await app.accounts.create(s, details, requestId);
      const revised = await app.accounts.update(s, account.id, 1, {
        ...details,
        nickname: "Conta sintética revisada",
      });
      const created = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id),
      });
      const edited = await app.ledger.update(s, created.id, {
        version: created.version,
        details: entry(account.id, { amount: "4321.09" }),
      });
      await app.ledger.remove(s, created.id, { version: edited.version });
      const card = await app.cards.create(s, {
        nickname: "Cartão sintético do registro",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 10,
        dueDay: 20,
        creditLimit: "9876.54",
        payAccountId: null,
        currency: "BRL",
      });
      const asset = await app.investments.createAsset(s, {
        name: "Ativo sintético do registro",
        ticker: "SYNC3",
        assetClass: "stock",
        listed: true,
        currency: "BRL",
      });
      const report = await app.reports.saveVersion(s, {
        type: "summary",
        from: "2026-10-01",
        to: "2026-11-30",
      });
      const files = new PostgresReportFiles(app.database);
      const context = await workspace.authorize(s, "reports:write");
      const file = await files.request(context, report.id, "pt-BR");
      // Asking again for a pending file changes nothing.
      await files.request(context, report.id, "pt-BR");
      const claim = await files.claim(context, file.id);
      expect(claim).not.toBeNull();

      const changes = await changesOf(tenantId, start);
      expect(changes.map((change) => change.seq)).toEqual(
        changes.map((_, index) => start + index + 1),
      );
      expect(await cursorOf(tenantId)).toBe(start + changes.length);
      const of = (collection: string, id: string) =>
        changes
          .filter(
            (change) => change.collection === collection && change.id === id,
          )
          .map(({ version, op }) => ({ version, op }));
      expect(of("accounts.accounts", account.id)).toEqual([
        { version: 1, op: "upsert" },
        { version: revised.version, op: "upsert" },
      ]);
      expect(of("ledger.entries", created.id)).toEqual([
        { version: 1, op: "upsert" },
        { version: edited.version, op: "upsert" },
        { version: edited.version + 1, op: "delete" },
      ]);
      // The tombstone keeps the row version its envelope is bound to.
      expect(await versionOf("ledger_entries", created.id)).toBe(
        edited.version,
      );
      expect(of("cards.cards", card.id)).toEqual([
        { version: 1, op: "upsert" },
      ]);
      expect(of("investments.assets", asset.id)).toEqual([
        { version: 1, op: "upsert" },
      ]);
      expect(of("reports.versions", report.id)).toEqual([
        { version: 1, op: "upsert" },
      ]);
      expect(of("reports.files", file.id)).toEqual([
        { version: 1, op: "upsert" },
        { version: 2, op: "upsert" },
      ]);
      expect(await versionOf("report_files", file.id)).toBe(2);
      // Every upsert matches the version stored for it; nothing internal is logged.
      const tables = Object.entries(syncTables);
      for (const change of changes.filter((item) => item.op === "upsert")) {
        const [table] = tables.find(([, name]) => name === change.collection)!;
        const latest = changes.filter((item) => item.id === change.id).at(-1)!;
        if (latest === change)
          expect([
            change.collection,
            await versionOf(table, change.id),
          ]).toEqual([change.collection, change.version]);
      }
      const logged = new Set(changes.map((change) => change.collection));
      for (const name of logged) expect(isSyncCollection(name)).toBe(true);
      expect(logged.has("ledger.entries")).toBe(true);
      expect(changes.some((change) => change.id === requestId)).toBe(false);
    });

    it("logs nothing when the transaction fails", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const start = await cursorOf(tenantId);
      const context = await workspace.authorize(s, "ledger:write");
      const viewId = randomUUID();
      await expect(
        app.database.run(context, "ledger:write", async (tx) => {
          await app.ledgerRepo.changeLedgerIn(tx, context, (state) => {
            state.views.push({
              id: viewId,
              version: 0,
              name: "Visão sintética desfeita",
            } as never);
          });
          throw new ApplicationFailure("invalid");
        }),
      ).rejects.toMatchObject({ code: "invalid" });
      const account = await app.accounts.create(s, details, randomUUID());
      await expect(
        app.accounts.update(s, account.id, 7, details),
      ).rejects.toMatchObject({ code: "conflict" });
      expect(await changesOf(tenantId, start)).toEqual([
        {
          seq: start + 1,
          collection: "accounts.accounts",
          id: account.id,
          version: 1,
          op: "upsert",
        },
      ]);
      expect(await rowText("ledger_views", viewId)).toBe("undefined");
    });

    it("refuses a state store over a table missing from the sync map", () => {
      const app = build();
      expect(
        () =>
          new PostgresStateStore(
            app.database,
            app.enc,
            { items: { table: "unmapped_items", purpose: "unmapped-item" } },
            { read: "ledger:read", write: "ledger:write" },
            "unmapped",
          ),
      ).toThrow("sync collection map");
    });

    it("orders concurrent commits of different modules by commit, without gaps or deadlock", async () => {
      const wide = new Pool({ connectionString: webUrl, max: 6 });
      pools.push(wide);
      const app = build(wide);
      const tenantId = await tenantOf(s);
      const account = await app.accounts.create(s, details, randomUUID());
      const start = await cursorOf(tenantId);
      // Hold the cursor in an open transaction: later commits of the tenant must wait for it.
      const holder = await wide.connect();
      let committed = false;
      try {
        await holder.query("BEGIN");
        await holder.query(
          "SELECT set_config('vintilha.tenant_id', $1, true)",
          [tenantId],
        );
        await holder.query(
          "UPDATE vintilha.sync_cursors SET seq = seq + 1 WHERE tenant_id = $1",
          [tenantId],
        );
        const writes = Promise.all([
          app.ledger.create(s, {
            requestId: randomUUID(),
            details: entry(account.id),
          }),
          app.cards.create(s, {
            nickname: "Cartão concorrente",
            institutionId: null,
            last4: null,
            product: "",
            closingDay: 5,
            dueDay: 15,
            creditLimit: null,
            payAccountId: null,
            currency: "BRL",
          }),
          app.planning.createGoal(s, {
            kind: "goal",
            name: "Meta concorrente",
            target: "500.00",
            deadline: "2027-05-10",
            priority: 1,
            accountId: account.id,
            categoryId: null,
            emergencyMonths: null,
            essentialCategoryIds: [],
            essentialMonthly: null,
          }),
          // Composed write: sharing and ledger locks in one transaction.
          app.sharing.create(s, {
            requestId: randomUUID(),
            entryId: null,
            description: "Partilha concorrente",
            date: "2026-11-01",
            total: "30.00",
            method: "equal",
            paidBy: "__me__",
            participants: [
              { person: "__me__", value: null },
              { person: "Pessoa Sintética", value: null },
            ],
          }),
        ]).then((result) => {
          committed = true;
          return result;
        });
        await new Promise((resolve) => setTimeout(resolve, 400));
        expect(committed).toBe(false);
        expect(await changesOf(tenantId, start)).toEqual([]);
        await holder.query(
          "INSERT INTO vintilha.sync_changes (tenant_id, seq, collection, entity_id, version, op) VALUES ($1, $2, 'accounts.accounts', $3, 9, 'upsert')",
          [tenantId, start + 1, account.id],
        );
        await holder.query("COMMIT");
        await writes;
      } finally {
        if (!committed) await holder.query("ROLLBACK").catch(() => undefined);
        holder.release();
      }
      const changes = await changesOf(tenantId, start);
      expect(changes[0]).toMatchObject({ seq: start + 1, version: 9 });
      expect(changes.map((change) => change.seq)).toEqual(
        changes.map((_, index) => start + index + 1),
      );
      expect(new Set(changes.map((change) => change.collection))).toEqual(
        new Set([
          "accounts.accounts",
          "ledger.entries",
          "cards.cards",
          "planning.goals",
          "sharing.expenses",
        ]),
      );
    });

    it("isolates the log and the cursor between tenants under RLS", async () => {
      const app = build();
      const [mine, other] = [await tenantOf(s), await tenantOf(t)];
      await app.accounts.create(t, details, randomUUID());
      const context = await workspace.authorize(t, "accounts:read");
      const writer = await workspace.authorize(t, "accounts:write");
      const seen = await app.database.run(
        context,
        "accounts:read",
        async (tx) => {
          const changes = await tx.execute(
            sql`SELECT DISTINCT tenant_id::text AS tenant FROM vintilha.sync_changes`,
          );
          const cursors = await tx.execute(
            sql`SELECT tenant_id::text AS tenant FROM vintilha.sync_cursors`,
          );
          return [...changes.rows, ...cursors.rows].map((row) => row.tenant);
        },
      );
      expect(new Set(seen)).toEqual(new Set([other]));
      await expect(
        app.database.run(writer, "accounts:write", (tx) =>
          tx.execute(
            sql`INSERT INTO vintilha.sync_changes (tenant_id, seq, collection, entity_id, version, op) VALUES (${mine}::uuid, 999999, 'accounts.accounts', ${randomUUID()}::uuid, 1, 'upsert')`,
          ),
        ),
      ).rejects.toThrow("Persistence unavailable");
      await expect(
        app.database.run(writer, "accounts:write", (tx) =>
          tx.execute(
            sql`UPDATE vintilha.sync_cursors SET seq = seq + 100 WHERE tenant_id = ${mine}::uuid`,
          ),
        ),
      ).resolves.toMatchObject({ rowCount: 0 });
      await expect(
        pool.query("DELETE FROM vintilha.sync_changes"),
      ).rejects.toMatchObject({ code: "42501" });
    });

    it("keeps only metadata in the log: no value, name or description", async () => {
      const tenantId = await tenantOf(s);
      const { rows: columns } = await admin.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='vintilha' AND table_name='sync_changes' ORDER BY ordinal_position",
      );
      expect(columns.map((row) => row.column_name)).toEqual([
        "tenant_id",
        "seq",
        "collection",
        "entity_id",
        "version",
        "op",
        "changed_at",
      ]);
      const { rows } = await admin.query(
        "SELECT row_to_json(c)::text AS row FROM vintilha.sync_changes c WHERE tenant_id=$1",
        [tenantId],
      );
      expect(rows.length).toBeGreaterThan(0);
      const text = rows.map((row) => row.row).join("\n");
      for (const secret of [
        "1234.56",
        "4321.09",
        "9876.54",
        "Compra sintética",
        "Conta sintética revisada",
        "Cartão sintético do registro",
      ])
        expect(text).not.toContain(secret);
    });

    it("snapshots collections and the cursor in one read, with values opened and report content left out", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const account = await app.accounts.create(s, details, randomUUID());
      const created = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id, { amount: "2468.10" }),
      });
      const report = await app.reports.saveVersion(s, {
        type: "summary",
        from: "2026-10-01",
        to: "2026-11-30",
      });
      const snapshot = await app.sync.snapshot(s, {
        collections: "accounts.accounts,ledger.entries,reports.versions",
      });
      expect(snapshot.cursor).toBe(await cursorOf(tenantId));
      expect(snapshot.collections["accounts.accounts"]).toContainEqual(
        expect.objectContaining({
          id: account.id,
          version: 1,
          nickname: details.nickname,
        }),
      );
      expect(
        snapshot.collections["ledger.entries"]!.find(
          (item) => item.id === created.id,
        ),
      ).toMatchObject({ amount: "2468.10", version: created.version });
      const version = snapshot.collections["reports.versions"]!.find(
        (item) => item.id === report.id,
      )!;
      expect(version).toMatchObject({ id: report.id, version: 1 });
      expect(version).not.toHaveProperty("document");
      expect(Object.keys(snapshot.collections).sort()).toEqual([
        "accounts.accounts",
        "ledger.entries",
        "reports.versions",
      ]);
    });

    it("pages the feed after a cursor, without bodies for removals, and resets outside the log", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const start = await cursorOf(tenantId);
      const account = await app.accounts.create(s, details, randomUUID());
      const kept = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id, { amount: "11.11" }),
      });
      const removed = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id),
      });
      await app.ledger.remove(s, removed.id, { version: removed.version });
      const end = await cursorOf(tenantId);
      const pages = [];
      let since = start;
      for (;;) {
        const page = await app.sync.changes(s, { since, limit: 2 });
        if (page.reset) throw new Error("unexpected reset");
        pages.push(page);
        since = page.cursor;
        if (!page.hasMore) break;
      }
      expect(since).toBe(end);
      expect(pages.length).toBeGreaterThan(1);
      const all = pages.flatMap((page) => page.changes);
      expect(all.find((change) => change.id === kept.id)).toMatchObject({
        collection: "ledger.entries",
        op: "upsert",
        entity: { id: kept.id, amount: "11.11" },
      });
      const removal = all.filter((change) => change.id === removed.id).at(-1)!;
      expect(removal).toMatchObject({
        op: "delete",
        version: removed.version + 1,
      });
      expect(removal).not.toHaveProperty("entity");
      // An upsert whose entity is gone by now carries no body; the removal follows it.
      for (const change of all.filter(
        (item) => item.id === removed.id && item.op === "upsert",
      ))
        expect(change).not.toHaveProperty("entity");
      await expect(app.sync.changes(s, { since: end })).resolves.toEqual({
        cursor: end,
        hasMore: false,
        changes: [],
      });
      await expect(app.sync.changes(s, { since: end + 1 })).resolves.toEqual({
        reset: true,
      });
      await expect(app.sync.changes(s, { since: -1 })).rejects.toMatchObject({
        code: "invalid",
      });
    });

    it("leaves collections without the read capability out of the feed and refuses them in snapshots", async () => {
      const refused = new Set(["cards:read"]);
      const limited = {
        authorize: async (token: string | undefined, capability: string) => {
          if (refused.has(capability))
            throw new ApplicationFailure("forbidden");
          return workspace.authorize(token, capability as never);
        },
      };
      const app = build();
      const sync = new Sync(limited, new PostgresSync(app.database, app.enc));
      const tenantId = await tenantOf(s);
      const start = await cursorOf(tenantId);
      const card = await app.cards.create(s, {
        nickname: "Cartão fora do alcance",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 3,
        dueDay: 13,
        creditLimit: null,
        payAccountId: null,
        currency: "BRL",
      });
      const account = await app.accounts.create(s, details, randomUUID());
      const page = await sync.changes(s, { since: start });
      if (page.reset) throw new Error("unexpected reset");
      expect(page.cursor).toBe(await cursorOf(tenantId));
      expect(page.changes.map((change) => change.id)).toEqual([account.id]);
      expect(JSON.stringify(page)).not.toContain(card.id);
      await expect(
        sync.snapshot(s, { collections: "cards.cards" }),
      ).rejects.toMatchObject({ code: "forbidden" });
    });

    it("answers each module's write with its changed entities, and nothing for a rolled-back one", async () => {
      const app = build();
      const captured = async <T>(write: () => Promise<T>) => {
        const { result, committed } = await captureCommits(write);
        expect(committed.cursor).not.toBeNull();
        return {
          result,
          sync: await app.sync.written(s, {
            cursor: committed.cursor!,
            changes: committed.changes,
          }),
        };
      };
      const bodyOf = (
        sync: Awaited<ReturnType<typeof captured>>["sync"],
        collection: string,
        id: string,
      ) =>
        sync.changes.find(
          (change) => change.collection === collection && change.id === id,
        )?.entity;
      const account = await captured(() =>
        app.accounts.create(s, details, randomUUID()),
      );
      expect(
        bodyOf(account.sync, "accounts.accounts", account.result.id),
      ).toMatchObject({
        version: 1,
        nickname: details.nickname,
      });
      const movement = await captured(() =>
        app.ledger.create(s, {
          requestId: randomUUID(),
          details: entry(account.result.id, { amount: "77.07" }),
        }),
      );
      expect(
        bodyOf(movement.sync, "ledger.entries", movement.result.id),
      ).toMatchObject({ amount: "77.07", version: movement.result.version });
      expect(movement.sync.cursor).toBe(await cursorOf(await tenantOf(s)));
      const card = await captured(() =>
        app.cards.create(s, {
          nickname: "Cartão da resposta",
          institutionId: null,
          last4: null,
          product: "",
          closingDay: 8,
          dueDay: 18,
          creditLimit: "1500.00",
          payAccountId: null,
          currency: "BRL",
        }),
      );
      expect(bodyOf(card.sync, "cards.cards", card.result.id)).toMatchObject({
        creditLimit: "1500.00",
      });
      const goal = await captured(() =>
        app.planning.createGoal(s, {
          kind: "goal",
          name: "Meta da resposta",
          target: "300.00",
          deadline: "2027-05-10",
          priority: 1,
          accountId: account.result.id,
          categoryId: null,
          emergencyMonths: null,
          essentialCategoryIds: [],
          essentialMonthly: null,
        }),
      );
      expect(bodyOf(goal.sync, "planning.goals", goal.result.id)).toMatchObject(
        {
          target: "300.00",
        },
      );
      const asset = await captured(() =>
        app.investments.createAsset(s, {
          name: "Ativo da resposta",
          ticker: "RESP3",
          assetClass: "stock",
          listed: true,
          currency: "BRL",
        }),
      );
      expect(
        bodyOf(asset.sync, "investments.assets", asset.result.id),
      ).toMatchObject({ ticker: "RESP3" });
      const shared = await captured(() =>
        app.sharing.create(s, {
          requestId: randomUUID(),
          entryId: null,
          description: "Partilha da resposta",
          date: "2026-11-01",
          total: "40.00",
          method: "equal",
          paidBy: "__me__",
          participants: [
            { person: "__me__", value: null },
            { person: "Pessoa Sintética", value: null },
          ],
        }),
      );
      expect(
        bodyOf(shared.sync, "sharing.expenses", shared.result.id),
      ).toMatchObject({ total: "40.00" });
      const report = await captured(() =>
        app.reports.saveVersion(s, {
          type: "summary",
          from: "2026-10-01",
          to: "2026-11-30",
        }),
      );
      const reportBody = bodyOf(
        report.sync,
        "reports.versions",
        report.result.id,
      );
      expect(reportBody).toMatchObject({ version: 1 });
      expect(reportBody).not.toHaveProperty("document");

      const context = await workspace.authorize(s, "ledger:write");
      const { committed } = await captureCommits(async () => {
        await app.database
          .run(context, "ledger:write", async (tx) => {
            await app.ledgerRepo.changeLedgerIn(tx, context, (state) => {
              state.views.push({
                id: randomUUID(),
                version: 0,
                name: "Visão desfeita",
              } as never);
            });
            throw new ApplicationFailure("invalid");
          })
          .catch(() => undefined);
      });
      expect(committed).toEqual({ cursor: null, changes: [] });
    });

    it("accounts and balances: commands on a synced copy match the stored entities, and read models match the server", async () => {
      const app = build();
      const account = await app.accounts.create(s, details, randomUUID());
      await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id, { amount: "12.34", date: "2026-11-03" }),
      });
      const collections = "accounts.accounts,balances.references";
      const before = await app.sync.snapshot(s, { collections });
      const input = {
        version: null,
        date: "2026-11-01",
        amount: "500.05",
        note: "Saldo sintético",
      };
      await app.balances.setReference(s, account.id, input);
      const edit = { ...details, nickname: "Conta sintética editada" };
      await app.accounts.update(s, account.id, 1, edit);
      const after = await app.sync.snapshot(s, { collections });

      const draft = {
        references: structuredClone(
          before.collections["balances.references"] ?? [],
        ) as unknown as BalancesState["references"],
      };
      const expected = setBalanceReference(
        draft,
        { ...input, accountId: account.id },
        { now: "2026-11-10T12:00:00.000Z" },
      );
      expect(
        after.collections["balances.references"]!.find(
          (item) => item.id === account.id,
        ),
      ).toEqual({ ...expected, version: 1 });
      const { id, version, ...record } = before.collections[
        "accounts.accounts"
      ]!.find((item) => item.id === account.id)!;
      expect(
        after.collections["accounts.accounts"]!.find(
          (item) => item.id === account.id,
        ),
      ).toEqual({
        ...editAccount(record as unknown as AccountRecord, edit),
        id,
        version: version + 1,
      });

      const ledger = await app.sync.snapshot(s, {
        collections:
          "accounts.accounts,balances.references,ledger.entries,ledger.rates",
      });
      const fromSync = balanceSummaries(
        {
          accounts: ledger.collections["accounts.accounts"] as never,
          references: (
            ledger.collections[
              "balances.references"
            ] as unknown as BalancesState["references"]
          ).map(toBalanceReference),
          entries: ledger.collections["ledger.entries"] as never,
          rates: ledger.collections["ledger.rates"] as never,
        },
        [],
        "2026-11-10",
      );
      const byAccount = <T extends { accountId: string }>(list: T[]) =>
        [...list].sort((x, y) => x.accountId.localeCompare(y.accountId));
      expect(byAccount(fromSync)).toEqual(
        byAccount(await app.balances.summaries(s)),
      );
      expect(
        fromSync.find((item) => item.accountId === account.id),
      ).toMatchObject({ balance: "487.71" });
    });

    it("movements: commands on a synced copy match the stored entities, and the query read model matches the server", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const account = await app.accounts.create(s, details, randomUUID());
      const created = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id, { amount: "40.40" }),
      });
      const ledgerState = async () => {
        const snapshot = await app.sync.snapshot(s, {
          collections:
            "ledger.entries,ledger.labels,ledger.rules,ledger.attachments,ledger.rates",
        });
        const state = emptyLedgerState();
        state.entries = (
          snapshot.collections["ledger.entries"] as unknown as EntryRecord[]
        ).map((record) => entryFromRecord(record, tenantId));
        state.labels = snapshot.collections["ledger.labels"] as never;
        state.rules = snapshot.collections["ledger.rules"] as never;
        state.attachments = snapshot.collections["ledger.attachments"] as never;
        state.rates = snapshot.collections["ledger.rates"] as never;
        return { state, snapshot };
      };
      const before = await ledgerState();
      const edit = {
        version: created.version,
        details: entry(account.id, { amount: "41.41", payee: "Outra loja" }),
      };
      await app.ledger.update(s, created.id, edit);
      const after = await ledgerState();
      const expected = updateEntry(
        before.state,
        { id: created.id, ...edit, details: edit.details as EntryDetails },
        { now: "2026-11-10T12:00:00.000Z", newId: randomUUID },
      );
      const stored = after.snapshot.collections["ledger.entries"]!.find(
        (item) => item.id === created.id,
      );
      // Revisions stay on the server: the copy receives an empty list, and nothing else differs.
      expect(stored).toEqual({
        ...entryToRecord(
          before.state.entries.find((item) => item.id === expected.id)!,
        ),
        history: [],
      });
      expect(
        after.snapshot.collections["ledger.entries"]!.every(
          (item) => (item.history as unknown[]).length === 0,
        ),
      ).toBe(true);
      expect((await app.ledger.get(s, created.id)).history).toMatchObject([
        { version: 1, details: { amount: "40.40" } },
        { version: 2, details: { amount: "41.41" } },
      ]);

      const filters = { accountId: account.id };
      const accounts = (
        await app.sync.snapshot(s, { collections: "accounts.accounts" })
      ).collections["accounts.accounts"]!.sort((x, y) =>
        x.id.localeCompare(y.id),
      ) as never;
      const answer = await app.ledger.query(s, filters);
      expect(
        ledgerQuery(after.state, accounts, filtersSchema.parse(filters)),
      ).toEqual({
        ...answer,
        entries: answer.entries.map((item) => ({ ...item, history: [] })),
      });
    });

    it("cards: commands on a synced copy match the stored entities, and the collection read model matches the server", async () => {
      const app = build();
      const card = await app.cards.create(s, {
        nickname: "Cartão de paridade",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 10,
        dueDay: 20,
        creditLimit: "2000.00",
        payAccountId: null,
        currency: "BRL",
      });
      const collections = "cards.cards,cards.charges,cards.obligations";
      const before = await app.sync.snapshot(s, { collections });
      const input = {
        requestId: randomUUID(),
        details: {
          kind: "purchase" as const,
          date: "2026-11-05",
          description: "Compra de paridade",
          merchant: "Loja",
          amount: "333.33",
          installments: 3,
          installmentNumber: null,
          firstCycle: "2026-11",
          categoryId: null,
          refundOf: null,
        },
      };
      const charge = await app.cards.addCharge(s, card.id, input);
      const after = await app.sync.snapshot(s, { collections });
      const draft = structuredClone({
        cards: before.collections["cards.cards"],
        charges: before.collections["cards.charges"],
        obligations: before.collections["cards.obligations"],
      }) as unknown as CardsState;
      const expected = addCharge(
        draft,
        { cardId: card.id, ...input },
        { newId: () => charge.id },
      );
      expect(
        after.collections["cards.charges"]!.find(
          (item) => item.id === charge.id,
        ),
      ).toEqual({ ...expected, version: 1 });

      const ledger = await app.sync.snapshot(s, {
        collections: "ledger.entries",
      });
      const state = {
        cards: after.collections["cards.cards"],
        charges: after.collections["cards.charges"],
        obligations: after.collections["cards.obligations"],
      } as unknown as CardsState;
      expect(
        cardsCollection(
          state,
          cardPayments(ledger.collections["ledger.entries"] as never),
          "2026-11",
          "2026-11-12",
        ),
      ).toEqual(await app.cards.collection(s, { month: "2026-11" }));
    });

    it("planning: commands on a synced copy match the stored entities, and the budget and goal read models match the server", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const account = await app.accounts.create(s, details, randomUUID());
      const goal = await app.planning.createGoal(s, {
        kind: "goal",
        name: "Meta de paridade",
        target: "900.00",
        deadline: "2027-05-10",
        priority: 1,
        accountId: account.id,
        categoryId: null,
        emergencyMonths: null,
        essentialCategoryIds: [],
        essentialMonthly: null,
      });
      const collections =
        "planning.budgets,planning.goals,planning.recurrences,planning.scenarios,planning.dismissals,planning.envelopes";
      const planningOf = (
        snapshot: Awaited<ReturnType<typeof app.sync.snapshot>>,
      ) =>
        ({
          budgets: snapshot.collections["planning.budgets"],
          goals: snapshot.collections["planning.goals"],
          recurrences: snapshot.collections["planning.recurrences"],
          scenarios: snapshot.collections["planning.scenarios"],
          dismissals: snapshot.collections["planning.dismissals"],
          envelopes: snapshot.collections["planning.envelopes"],
        }) as unknown as PlanningState;
      const before = await app.sync.snapshot(s, { collections });
      const change = {
        action: "contribute" as const,
        version: goal.version,
        requestId: randomUUID(),
        date: "2026-11-02",
        amount: "123.45",
        note: "",
      };
      await app.planning.changeGoal(s, goal.id, change);
      const after = await app.sync.snapshot(s, { collections });
      const draft = structuredClone(planningOf(before));
      const expected = changeGoal(draft, { id: goal.id, change });
      expect(
        after.collections["planning.goals"]!.find(
          (item) => item.id === goal.id,
        ),
      ).toEqual({ ...expected, version: goal.version + 1 });

      const sources = await app.sync.snapshot(s, {
        collections:
          "ledger.entries,ledger.labels,ledger.rates,cards.charges,accounts.accounts,balances.references",
      });
      const ledger = {
        entries: (
          sources.collections["ledger.entries"] as unknown as EntryRecord[]
        ).map((record) => entryFromRecord(record, tenantId)),
        labels: sources.collections["ledger.labels"] as never,
        rates: sources.collections["ledger.rates"] as never,
      };
      const state = planningOf(after);
      expect(
        budgetsView(
          {
            state,
            ledger,
            charges: sources.collections["cards.charges"] as never,
            today: "2026-11-12",
          },
          { month: "2026-11" },
        ),
      ).toEqual(await app.planning.budgets(s, { month: "2026-11" }));
      const summaries = await app.balances.summaries(s);
      expect(
        goalsView({ state, ledger, summaries, today: "2026-11-12" }),
      ).toEqual(await app.planning.goals(s));
    });

    it("investments: commands on a synced copy match the stored entities, and the portfolio read model matches the server", async () => {
      const app = build();
      const broker = await app.accounts.create(
        s,
        { ...details, type: "investment" },
        randomUUID(),
      );
      const asset = await app.investments.createAsset(s, {
        name: "Ativo de paridade",
        ticker: "PARI3",
        assetClass: "stock",
        listed: true,
        currency: "BRL",
      });
      const collections =
        "investments.assets,investments.declarations,investments.quotes,investments.incomes,investments.netWorthItems,investments.operations,investments.events";
      const stateOf = (
        snapshot: Awaited<ReturnType<typeof app.sync.snapshot>>,
      ) =>
        ({
          assets: snapshot.collections["investments.assets"],
          declarations: snapshot.collections["investments.declarations"],
          quotes: snapshot.collections["investments.quotes"],
          incomes: snapshot.collections["investments.incomes"],
          items: snapshot.collections["investments.netWorthItems"],
          operations: snapshot.collections["investments.operations"],
          events: snapshot.collections["investments.events"],
        }) as unknown as InvestmentsState;
      const before = await app.sync.snapshot(s, { collections });
      const input = {
        assetId: asset.id,
        accountId: broker.id,
        type: "buy" as const,
        date: "2026-10-01",
        quantity: "7",
        unitPrice: null,
        grossTotal: "100.00",
        costs: "1.11",
        note: "",
        recordQuote: true,
      };
      const saved = await app.investments.addOperation(s, input);
      const after = await app.sync.snapshot(s, { collections });
      const draft = structuredClone(stateOf(before));
      const ids = [
        saved.id,
        ...after.collections["investments.quotes"]!.filter(
          (q) =>
            !before.collections["investments.quotes"]!.some(
              (b) => b.id === q.id,
            ),
        ).map((q) => q.id),
      ];
      const expected = addOperation(draft, input, {
        newId: () => ids.shift()!,
      });
      expect(
        after.collections["investments.operations"]!.find(
          (item) => item.id === saved.id,
        ),
      ).toEqual({ ...expected.operation, version: 1 });
      expect(after.collections["investments.quotes"]).toEqual(
        expect.arrayContaining(
          draft.quotes
            .filter((q) => q.version === 0)
            .map((q) => ({ ...q, version: 1 })),
        ),
      );
      expect(portfolioView(stateOf(after), "2026-11-12")).toEqual(
        await app.investments.portfolio(s, { date: "2026-11-12" }),
      );
    });

    it("names the entity of a conflict so its current version can be read", async () => {
      const app = build();
      const account = await app.accounts.create(s, details, randomUUID());
      await app.accounts.update(s, account.id, 1, details);
      const failure = await app.accounts
        .update(s, account.id, 1, details)
        .catch((error: unknown) => error);
      expect(failure).toMatchObject({
        code: "conflict",
        subject: { collection: "accounts.accounts", id: account.id },
      });
      await expect(
        app.sync.current(s, (failure as ApplicationFailure).subject!),
      ).resolves.toMatchObject({ id: account.id, version: 2 });
      await app.balances.setReference(s, account.id, {
        version: null,
        date: "2026-11-01",
        amount: "1.00",
        note: "",
      });
      await expect(
        app.balances.setReference(s, account.id, {
          version: null,
          date: "2026-11-01",
          amount: "2.00",
          note: "",
        }),
      ).rejects.toMatchObject({
        code: "conflict",
        subject: { collection: "balances.references", id: account.id },
      });
    });

    it("compacts changes older than the retention through the worker, and resets cursors left behind", async () => {
      const u = workspace.start().token;
      const context = await workspace.authorize(u, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
      const app = build();
      await app.accounts.create(u, details, randomUUID());
      await app.accounts.create(u, details, randomUUID());
      // The first change is old; the second is recent.
      await admin.query(
        "UPDATE vintilha.sync_changes SET changed_at = now() - interval '100 days' WHERE tenant_id = $1 AND seq = 1",
        [context.tenantId],
      );
      await expect(
        workerPool.query("DELETE FROM vintilha.sync_changes"),
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        pool.query("SELECT vintilha_jobs.compact_sync_changes(90, 100)"),
      ).rejects.toMatchObject({ code: "42501" });
      const { rows } = await workerPool.query(
        "SELECT vintilha_jobs.compact_sync_changes(90, 100) AS removed",
      );
      expect(rows[0].removed).toBeGreaterThanOrEqual(1);
      expect((await changesOf(context.tenantId)).map((c) => c.seq)).toEqual([
        2,
      ]);
      await expect(app.sync.changes(u, { since: 0 })).resolves.toEqual({
        reset: true,
      });
      await expect(app.sync.changes(u, { since: 1 })).resolves.toMatchObject({
        cursor: 2,
        hasMore: false,
      });
      // Everything compacted: a cursor behind the tenant's cursor still resets.
      await admin.query(
        "UPDATE vintilha.sync_changes SET changed_at = now() - interval '100 days' WHERE tenant_id = $1",
        [context.tenantId],
      );
      await workerPool.query(
        "SELECT vintilha_jobs.compact_sync_changes(90, 100)",
      );
      expect(await changesOf(context.tenantId)).toEqual([]);
      await expect(app.sync.changes(u, { since: 1 })).resolves.toEqual({
        reset: true,
      });
      await expect(app.sync.changes(u, { since: 2 })).resolves.toEqual({
        cursor: 2,
        hasMore: false,
        changes: [],
      });
    });

    it("creates entities with the ids a client sent, and refuses an id already used", async () => {
      const app = build();
      const accountId = randomUUID();
      const account = await withClientIds([accountId], () =>
        app.accounts.create(s, details, randomUUID()),
      );
      expect(account.id).toBe(accountId);
      const [entryId, otherId] = [randomUUID(), randomUUID()];
      const created = await withClientIds([entryId], () =>
        app.ledger.create(s, {
          requestId: randomUUID(),
          details: entry(account.id),
        }),
      );
      expect(created.id).toBe(entryId);
      await expect(
        withClientIds([accountId], () =>
          app.accounts.create(s, details, randomUUID()),
        ),
      ).rejects.toMatchObject({
        code: "conflict",
        subject: { collection: "accounts.accounts", id: accountId },
      });
      await expect(
        withClientIds([entryId], () =>
          app.ledger.create(s, {
            requestId: randomUUID(),
            details: entry(account.id),
          }),
        ),
      ).rejects.toMatchObject({ code: "conflict" });
      // A removed entity's id stays taken: its tombstone is never reused.
      await app.ledger.remove(s, entryId, { version: created.version });
      await expect(
        withClientIds([entryId], () =>
          app.ledger.create(s, {
            requestId: randomUUID(),
            details: entry(account.id),
          }),
        ),
      ).rejects.toMatchObject({
        code: "conflict",
        subject: { collection: "ledger.entries", id: entryId },
      });
      const fresh = await withClientIds([otherId], () =>
        app.ledger.create(s, {
          requestId: randomUUID(),
          details: entry(account.id),
        }),
      );
      expect(fresh.id).toBe(otherId);
    });

    it("refuses the same creation sent again, in every module a flow creates in", async () => {
      const app = build();
      const creations: Record<string, () => Promise<{ id: string }>> = {
        "cards.cards": () =>
          app.cards.create(s, {
            nickname: "Cartão sintético repetido",
            institutionId: null,
            last4: null,
            product: "",
            closingDay: 10,
            dueDay: 20,
            creditLimit: "100.00",
            payAccountId: null,
            currency: "BRL",
          }),
        "planning.goals": () =>
          app.planning.createGoal(s, {
            kind: "goal",
            name: "Meta sintética repetida",
            target: "1200.00",
            deadline: null,
            priority: 1,
            accountId: null,
            categoryId: null,
            emergencyMonths: null,
            essentialCategoryIds: [],
            essentialMonthly: null,
          }),
        "planning.budgets": () =>
          app.planning.createBudget(s, {
            name: "Limite sintético repetido",
            categoryId: null,
            limit: "100.00",
            startMonth: "2026-11",
            carryOver: "reset",
            cardBase: "commitments",
            alertPercent: 80,
          }),
        "investments.assets": () =>
          app.investments.createAsset(s, {
            name: "Ativo sintético repetido",
            ticker: null,
            assetClass: "other",
            listed: false,
            currency: "BRL",
          }),
      };
      for (const [collection, create] of Object.entries(creations)) {
        const id = randomUUID();
        expect((await withClientIds([id], create)).id, collection).toBe(id);
        // The answer was lost and the person sent it again: one item, and the id to reach it.
        await expect(
          withClientIds([id], create),
          collection,
        ).rejects.toMatchObject({
          code: "conflict",
          subject: { collection, id },
        });
      }
    });

    it("every command of a scenario across modules writes what the same command does on a copy of the state", async () => {
      const failures: string[] = [];
      const pool200 = () => Array.from({ length: 200 }, () => randomUUID());
      const plain = (value: unknown): unknown =>
        JSON.parse(JSON.stringify(value ?? null));
      const comparable = (
        state: Record<string, unknown>,
      ): Record<string, unknown> =>
        Object.fromEntries(
          Object.entries(plain(state) as Record<string, unknown>)
            .filter(([key]) => key !== "requests")
            .map(([key, value]) => [
              key,
              // Movements compare in their stored and synced form, where an absent division
              // and `null` are the same record.
              key === "entries" && Array.isArray(value)
                ? comparable({
                    records: (value as Entry[]).map((item) =>
                      entryToRecord(item),
                    ),
                  }).records
                : value &&
                    typeof value === "object" &&
                    !Array.isArray(value) &&
                    Object.values(value).some(Array.isArray)
                  ? comparable(value as Record<string, unknown>)
                  : Array.isArray(value)
                    ? value
                        .map((item) => {
                          const { version, ...rest } = item as {
                            version?: number;
                          };
                          void version;
                          return rest as { id?: string };
                        })
                        .sort((a, b) =>
                          String(a.id).localeCompare(String(b.id)),
                        )
                    : value,
            ]),
        );
      const codeOf = (error: unknown) =>
        (error as { code?: string })?.code ?? String(error);
      const check = async <S>(
        name: string,
        read: () => Promise<S>,
        apply: (copy: S) => unknown,
        real: () => Promise<unknown>,
      ) => {
        const ids = pool200();
        const copy = structuredClone(await read());
        let replay: string | null = null;
        try {
          withClientIds(ids, () => apply(copy));
        } catch (error) {
          replay = codeOf(error);
        }
        let outcome: string | null = null;
        let result: unknown;
        try {
          result = await withClientIds(ids, real);
        } catch (error) {
          outcome = codeOf(error);
          if (outcome !== replay)
            failures.push(`${name}: server ${outcome}, command ${replay}`);
          throw error;
        }
        if (replay) failures.push(`${name}: server ok, command ${replay}`);
        else
          try {
            expect(comparable(copy as Record<string, unknown>)).toEqual(
              comparable((await read()) as Record<string, unknown>),
            );
          } catch {
            const left = comparable(copy as Record<string, unknown>);
            const right = comparable((await read()) as Record<string, unknown>);
            const fields = Object.keys(left).flatMap((key) => {
              const a = left[key] as { id?: string }[] | unknown;
              const b = right[key] as { id?: string }[] | unknown;
              if (!Array.isArray(a) || !Array.isArray(b))
                return JSON.stringify(a) === JSON.stringify(b) ? [] : [key];
              return [...a, ...b]
                .map((item) => item.id)
                .filter((id, i, all) => all.indexOf(id) === i)
                .flatMap((id) => {
                  const x = (a.find((item) => item.id === id) ?? {}) as Record<
                    string,
                    unknown
                  >;
                  const y = (b.find((item) => item.id === id) ?? {}) as Record<
                    string,
                    unknown
                  >;
                  return [...new Set([...Object.keys(x), ...Object.keys(y)])]
                    .filter(
                      (f) => JSON.stringify(x[f]) !== JSON.stringify(y[f]),
                    )
                    .map((f) =>
                      `${key}.${f}: ${JSON.stringify(x[f])} vs ${JSON.stringify(y[f])}`.slice(
                        0,
                        300,
                      ),
                    );
                });
            });
            failures.push(`${name}: ${fields.join(" | ")}`);
          }
        return result;
      };
      let session = "";
      let partial = 0;
      const readCapability: Record<string, AccountCapability> = {
        PostgresLedger: "ledger:read",
        PostgresBalances: "balances:read",
        PostgresCards: "cards:read",
        PostgresPlanning: "planning:read",
        PostgresInvestments: "investments:read",
        PostgresSharing: "sharing:read",
        PostgresReports: "reports:read",
        PostgresNotifications: "notifications:read",
      };
      const reading = (target: object) =>
        workspace.authorize(session, readCapability[target.constructor.name]!);
      const parity: Wrap = (repo) =>
        new Proxy(repo, {
          get(target, property, receiver) {
            const original = Reflect.get(target, property, receiver);
            if (typeof original !== "function") return original;
            const any = target as unknown as Record<
              string,
              (...args: unknown[]) => Promise<unknown>
            >;
            const name = `${target.constructor.name}.${String(property)}`;
            if (property === "changeLedger")
              return (
                context: AccessContext,
                fn: (state: unknown) => unknown,
                options?: { needs?: object },
              ) =>
                check(
                  `${name} ${JSON.stringify(options?.needs ?? "whole")}`,
                  async () =>
                    any.readLedger!.call(
                      target,
                      await reading(target),
                      undefined,
                      ["imports"],
                    ),
                  fn,
                  () => {
                    if (options?.needs) partial += 1;
                    return original.call(target, context, fn, options);
                  },
                );
            if (property === "change" && "list" in target)
              return (
                context: AccessContext,
                fn: (state: unknown) => unknown,
              ) =>
                check(
                  name,
                  async () => ({
                    references: (
                      (await any.list!.call(
                        target,
                        await reading(target),
                      )) as BalanceReference[]
                    ).map(({ accountId, ...rest }) => ({
                      ...rest,
                      id: accountId,
                    })),
                  }),
                  fn,
                  () => original.call(target, context, fn),
                );
            if (property === "change")
              return (
                context: AccessContext,
                fn: (state: unknown) => unknown,
              ) =>
                check(
                  name,
                  async () => any.read!.call(target, await reading(target)),
                  fn,
                  () => original.call(target, context, fn),
                );
            if (property === "changeWithLedger")
              return (
                context: AccessContext,
                ledgerContext: AccessContext,
                fn: (state: unknown, ledger: unknown) => unknown,
                needs?: object,
              ) => {
                const ledger = (target as unknown as { ledger: PostgresLedger })
                  .ledger;
                return check(
                  name,
                  async () => ({
                    sharing: await any.read!.call(
                      target,
                      await reading(target),
                    ),
                    ledger: await ledger.readLedger(
                      await workspace.authorize(session, "ledger:read"),
                      undefined,
                      ["imports"],
                    ),
                  }),
                  (both: { sharing: unknown; ledger: unknown }) =>
                    fn(both.sharing, both.ledger),
                  () =>
                    original.call(target, context, ledgerContext, fn, needs),
                );
              };
            return original.bind(target);
          },
        });
      const app = build(pool, parity);
      const v = workspace.start().token;
      session = v;
      const owner = await workspace.authorize(v, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [owner.tenantId, owner.actorId],
      );
      const account = await app.accounts.create(v, details, randomUUID());
      const other = await app.accounts.create(v, details, randomUUID());
      const broker = await app.accounts.create(
        v,
        { ...details, type: "investment" },
        randomUUID(),
      );
      // Balances and movements.
      await app.balances.setReference(v, account.id, {
        version: null,
        date: "2026-10-01",
        amount: "1000.00",
        note: "",
      });
      const label = await app.ledger.saveLabel(v, {
        name: "Mercado sintético",
        type: "category",
        icon: "shopping",
        parentId: null,
      });
      const spent = await app.ledger.create(v, {
        requestId: randomUUID(),
        details: entry(account.id, { amount: "33.33", categoryId: label.id }),
      });
      const edited = await app.ledger.update(v, spent.id, {
        version: spent.version,
        details: entry(account.id, { amount: "33.34", categoryId: label.id }),
      });
      const out = await app.ledger.create(v, {
        requestId: randomUUID(),
        details: entry(account.id, { amount: "50.00", date: "2026-11-03" }),
      });
      const inn = await app.ledger.create(v, {
        requestId: randomUUID(),
        details: entry(other.id, {
          kind: "income",
          amount: "50.00",
          date: "2026-11-03",
        }),
      });
      const linked = await app.ledger.linkTransfer(v, {
        outflowId: out.id,
        inflowId: inn.id,
        outflowVersion: out.version,
        inflowVersion: inn.version,
      });
      await app.ledger.unlinkTransfer(v, linked.id);
      await app.ledger.saveRate(v, {
        currency: "USD",
        date: "2026-11-01",
        rate: "5.4321",
        source: "Sintética",
      });
      const view = await app.ledger.saveView(v, {
        name: "Visão de paridade",
        filters: {},
      });
      await app.ledger.removeView(v, view.id);
      await app.ledger.remove(v, edited.id, { version: edited.version });
      // Cards.
      const card = await app.cards.create(v, {
        nickname: "Cartão de cenário",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 10,
        dueDay: 20,
        creditLimit: "1000.00",
        payAccountId: account.id,
        currency: "BRL",
      });
      const purchase = await app.cards.addCharge(v, card.id, {
        requestId: randomUUID(),
        details: {
          kind: "purchase",
          date: "2026-10-05",
          description: "Compra de cenário",
          merchant: "Loja",
          amount: "100.00",
          installments: 3,
          installmentNumber: null,
          firstCycle: "2026-10",
          categoryId: null,
          refundOf: null,
        },
      });
      await app.cards.addCharge(v, card.id, {
        requestId: randomUUID(),
        details: {
          kind: "refund",
          date: "2026-10-06",
          description: "Estorno de cenário",
          merchant: "Loja",
          amount: "10.00",
          installments: 1,
          installmentNumber: null,
          firstCycle: "2026-10",
          categoryId: null,
          refundOf: purchase.id,
        },
      });
      await app.cards.update(v, card.id, {
        action: "archive",
        version: card.version,
        archived: true,
      });
      // Planning.
      const goal = await app.planning.createGoal(v, {
        kind: "goal",
        name: "Meta de cenário",
        target: "600.00",
        deadline: "2027-05-10",
        priority: 1,
        accountId: account.id,
        categoryId: null,
        emergencyMonths: null,
        essentialCategoryIds: [],
        essentialMonthly: null,
      });
      await app.planning.changeGoal(v, goal.id, {
        action: "contribute",
        version: goal.version,
        requestId: randomUUID(),
        date: "2026-11-02",
        amount: "12.34",
        note: "",
      });
      await app.planning.createBudget(v, {
        name: "Limite de cenário",
        categoryId: label.id,
        limit: "500.00",
        startMonth: "2026-11",
        carryOver: "reset",
        cardBase: "consumption",
        alertPercent: 80,
      });
      const recurrence = await app.planning.createRecurrence(v, {
        name: "Aluguel de cenário",
        kind: "expense",
        amount: "1500.00",
        amountType: "fixed",
        unit: "month",
        interval: 1,
        startDate: "2026-01-05",
        endDate: null,
        accountId: account.id,
        categoryId: null,
        active: true,
      });
      await app.planning.changeRecurrence(v, recurrence.id, {
        action: "skip",
        version: recurrence.version,
        date: "2026-12-05",
      });
      const a = await app.planning.createEnvelope(v, {
        name: "Envelope A",
        categoryIds: [],
      });
      const b = await app.planning.createEnvelope(v, {
        name: "Envelope B",
        categoryIds: [],
      });
      const allocated = await app.planning.changeEnvelope(v, a.id, {
        action: "allocate",
        version: a.version,
        month: "2026-11",
        amount: "100.00",
      });
      await app.planning.changeEnvelope(v, a.id, {
        action: "move",
        version: allocated.version,
        month: "2026-11",
        amount: "33.33",
        toId: b.id,
      });
      // Investments.
      const asset = await app.investments.createAsset(v, {
        name: "Ativo de cenário",
        ticker: "CENA3",
        assetClass: "stock",
        listed: true,
        currency: "BRL",
      });
      const operation = await app.investments.addOperation(v, {
        assetId: asset.id,
        accountId: broker.id,
        type: "buy",
        date: "2026-10-01",
        quantity: "7",
        unitPrice: null,
        grossTotal: "100.00",
        costs: "1.11",
        note: "",
        recordQuote: true,
      });
      await app.investments.removeOperation(v, operation.id);
      // Sharing, settled with a reimbursement in the same unit of work.
      const shared = await app.sharing.create(v, {
        requestId: randomUUID(),
        entryId: null,
        description: "Partilha de cenário",
        date: "2026-11-01",
        total: "90.00",
        method: "equal",
        paidBy: "__me__",
        participants: [
          { person: "__me__", value: null },
          { person: "Pessoa Sintética", value: null },
        ],
      });
      await app.sharing.settle(v, shared.id, {
        requestId: randomUUID(),
        person: "Pessoa Sintética",
        amount: "45.00",
        accountId: account.id,
        date: "2026-11-04",
      });
      // Reconciliation and reports.
      const conference = await app.reconciliations.start(v, {
        requestId: randomUUID(),
        accountId: other.id,
        from: "2026-11-01",
        to: "2026-11-05",
        statementBalance: "10.00",
      });
      await app.reconciliations.remove(v, conference.id);
      await app.reports.saveVersion(v, {
        type: "summary",
        from: "2026-10-01",
        to: "2026-10-31",
      });
      // Commands that load only part of the ledger, among records they must not touch or miss.
      const refused = (attempt: Promise<unknown>, code: string) =>
        expect(attempt).rejects.toMatchObject({ code });
      await app.ledger.addStarterLabels(v, { locale: "pt-BR" });
      const kept = await app.ledger.saveLabel(v, {
        name: "Destino sintético",
        type: "category",
        icon: "shopping",
        parentId: null,
      });
      const gone = await app.ledger.saveLabel(v, {
        name: "Origem sintética",
        type: "category",
        icon: "shopping",
        parentId: null,
      });
      const tag = await app.ledger.saveLabel(v, {
        name: "Etiqueta sintética",
        type: "tag",
        parentId: null,
      });
      await refused(
        app.ledger.saveLabel(v, {
          name: "destino sintético",
          type: "category",
          icon: "shopping",
          parentId: null,
        }),
        "conflict",
      );
      const add = (overrides: Record<string, unknown>) =>
        app.ledger.create(v, {
          requestId: randomUUID(),
          details: entry(account.id, { date: "2026-10-20", ...overrides }),
        });
      const byCategory = await add({ categoryId: gone.id, tagIds: [tag.id] });
      const byPart = await add({
        amount: "30.00",
        splits: [
          { categoryId: gone.id, amount: "10.00", note: "" },
          { categoryId: kept.id, amount: "20.00", note: "" },
        ],
      });
      const untouched = await add({ description: "Padaria sintética" });
      const rule = await app.ledger.saveRule(v, {
        name: "Regra sintética",
        matchField: "description",
        matchType: "contains",
        matchValue: "padaria",
        accountId: null,
        setCategoryId: gone.id,
        addTagIds: [tag.id],
        renameTo: null,
        active: true,
        priority: 1,
      });
      await app.ledger.applyRuleToHistory(v, rule.id);
      const removal = await app.ledger.removeLabel(v, gone.id, {
        version: gone.version,
        replacementId: kept.id,
      });
      expect(removal.affected).toBe(3);
      const tagRemoval = await app.ledger.removeLabel(v, tag.id, {
        version: tag.version,
      });
      expect(tagRemoval.affected).toBe(2);
      await refused(
        app.ledger.removeLabel(v, gone.id, { version: 1 }),
        "notFound",
      );
      await app.ledger.removeRule(v, rule.id);
      const current = async (id: string) => app.ledger.get(v, id);
      const batchId = randomUUID();
      const selection = await Promise.all(
        [byCategory, byPart, untouched].map(async ({ id }) => ({
          id,
          version: (await current(id)).version,
        })),
      );
      const batch = {
        requestId: batchId,
        items: selection,
        change: { payee: "Lote sintético" },
      };
      await app.ledger.batchApply(v, batch);
      await app.ledger.batchApply(v, batch);
      await refused(
        app.ledger.batchApply(v, { ...batch, requestId: randomUUID() }),
        "conflict",
      );
      await app.ledger.batchUndo(v, batchId);
      await refused(app.ledger.batchUndo(v, batchId), "conflict");
      await refused(app.ledger.batchUndo(v, "not-an-id"), "notFound");
      // A repeated request answers the first entry, and a different one under it is refused.
      const again = { requestId: randomUUID(), details: entry(account.id) };
      const firstTry = await app.ledger.create(v, again);
      // Storage never hands the answered requests to a reader, so the copy cannot replay these.
      const direct = build();
      expect((await direct.ledger.create(v, again)).id).toBe(firstTry.id);
      await refused(
        direct.ledger.create(v, {
          ...again,
          details: entry(account.id, { amount: "1.00" }),
        }),
        "conflict",
      );
      await refused(
        app.ledger.update(v, firstTry.id, {
          version: 99,
          details: entry(account.id),
        }),
        "conflict",
      );
      for (const id of ["not-an-id", randomUUID()])
        await refused(app.ledger.remove(v, id, { version: 1 }), "notFound");
      // The invoice counts its own payments, and only those.
      const invoiced = await cardOwing(app, v, "200.00", 2);
      const pay = (
        amount: string,
        cycle: string,
        requestId: string = randomUUID(),
      ) =>
        app.cards.pay(v, invoiced.id, {
          requestId,
          cycle,
          accountId: account.id,
          date: "2026-11-20",
          amount,
        });
      await pay("60.00", "2026-11");
      await pay("100.00", "2026-12");
      await refused(pay("40.01", "2026-11"), "invalid");
      const settling = randomUUID();
      const settled = await pay("40.00", "2026-11", settling);
      expect(
        (
          await direct.cards.pay(v, invoiced.id, {
            requestId: settling,
            cycle: "2026-11",
            accountId: account.id,
            date: "2026-11-20",
            amount: "40.00",
          })
        ).id,
      ).toBe(settled.id);
      // An expected occurrence is paid once, and again only after its movement is removed.
      const occurrence = {
        requestId: randomUUID(),
        date: "2026-10-05",
        amount: "1499.99",
      };
      const rent = await app.planning.payOccurrence(
        v,
        recurrence.id,
        occurrence,
      );
      expect(
        (await direct.planning.payOccurrence(v, recurrence.id, occurrence)).id,
      ).toBe(rent.id);
      const repay = () =>
        app.planning.payOccurrence(v, recurrence.id, {
          requestId: randomUUID(),
          date: "2026-10-05",
        });
      await refused(repay(), "conflict");
      await app.ledger.remove(v, rent.id, { version: rent.version });
      expect((await repay()).amount).toBe("1500.00");
      // Conferring an account keeps to its period and to both ends of a transfer.
      await app.ledger.create(v, {
        requestId: randomUUID(),
        details: entry(account.id, {
          kind: "transfer",
          amount: "7.00",
          destinationAccountId: other.id,
          date: "2026-11-30",
          destinationDate: "2026-12-02",
        }),
      });
      await app.balances.setReference(v, other.id, {
        version: null,
        date: "2026-11-30",
        amount: "0.00",
        note: "",
      });
      const opened = await app.reconciliations.start(v, {
        requestId: randomUUID(),
        accountId: other.id,
        from: "2026-12-01",
        to: "2026-12-31",
        statementBalance: "10.00",
      });
      const difference = await app.reconciliations.get(v, opened.id);
      expect(difference.movements).toHaveLength(1);
      await app.reconciliations.adjust(v, opened.id, {
        version: opened.version,
        justification: "Ajuste sintético",
      });
      const ready = await app.reconciliations.get(v, opened.id);
      const closed = await app.reconciliations.close(v, opened.id, {
        version: ready.version,
      });
      expect(closed.entryIds).toHaveLength(2);
      const reopened = await app.reconciliations.get(v, opened.id);
      await app.reconciliations.reopen(v, opened.id, {
        version: reopened.version,
      });
      for (const signature of ["1", "2"])
        await app.review.dismiss(v, {
          key: "duplicate:synthetic",
          signature,
        });
      const attachment = await app.attachments.upload(v, untouched.id, {
        name: "recibo.pdf",
        type: "application/pdf",
        bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 1]),
      });
      await app.attachments.remove(v, attachment.id);
      const statement = {
        requestId: randomUUID(),
        format: "csv",
        fileName: "fatura.csv",
        target: { type: "card", id: card.id, cycle: "2026-11" },
        content: "Data;Descricao;Valor\n01/11/2026;Compra importada;-9,90\n",
        options: {
          hasHeader: true,
          dateFormat: "dd/mm/yyyy",
          decimalSeparator: ",",
          mapping: { date: 0, description: 1, amount: 2 },
        },
      };
      await app.imports.commit(v, statement);
      await app.imports.commit(v, statement);
      expect(failures).toEqual([]);
      expect(partial).toBeGreaterThan(40);
    });

    it("sends the screen the same changes whether a command loads the whole ledger or its part", async () => {
      const whole: Wrap = (repo) =>
        new Proxy(repo, {
          get(target, property) {
            const original: unknown = Reflect.get(target, property, target);
            if (typeof original !== "function") return original;
            if (property !== "changeLedger") return original.bind(target);
            return (
              context: AccessContext,
              change: unknown,
              options?: { needs?: object },
            ) =>
              original.call(target, context, change, {
                ...options,
                needs: undefined,
              });
          },
        });
      const scenario = async (app: ReturnType<typeof build>) => {
        const v = workspace.start().token;
        const { tenantId, actorId } = await workspace.authorize(
          v,
          "accounts:read",
        );
        await admin.query(
          "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
          [tenantId, actorId],
        );
        const sent: string[][] = [];
        // What privateHttp answers with a write: each changed entity, its version and its body.
        const step = async <T>(operation: () => Promise<T>) => {
          const { result, committed } = await captureCommits(operation);
          const { changes } = await app.sync.written(v, {
            cursor: committed.cursor!,
            changes: committed.changes,
          });
          sent.push([
            String(committed.changes.length),
            ...changes
              .map((change) =>
                JSON.stringify(change).replace(
                  /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gu,
                  "id",
                ),
              )
              .sort(),
          ]);
          return result;
        };
        const account = await app.accounts.create(v, details, randomUUID());
        const other = await app.accounts.create(v, details, randomUUID());
        const label = (name: string) =>
          step(() =>
            app.ledger.saveLabel(v, {
              name,
              type: "category",
              icon: "shopping",
              parentId: null,
            }),
          );
        const from = await label("Origem"),
          to = await label("Destino");
        const add = (overrides: Record<string, unknown>) =>
          step(() =>
            app.ledger.create(v, {
              requestId: randomUUID(),
              details: entry(account.id, overrides),
            }),
          );
        await add({ description: "Fica como está" });
        const one = await add({ amount: "10.00", categoryId: from.id });
        const two = await add({ amount: "20.00", categoryId: from.id });
        const out = await add({ amount: "50.00" });
        const inn = await add({
          kind: "income",
          amount: "50.00",
          accountId: other.id,
        });
        const edited = await step(() =>
          app.ledger.update(v, one.id, {
            version: one.version,
            details: entry(account.id, {
              amount: "11.00",
              categoryId: from.id,
            }),
          }),
        );
        await step(() =>
          app.ledger.removeLabel(v, from.id, {
            version: from.version,
            replacementId: to.id,
          }),
        );
        const batchId = randomUUID();
        await step(() =>
          app.ledger.batchApply(v, {
            requestId: batchId,
            items: [
              { id: one.id, version: edited.version + 1 },
              { id: two.id, version: two.version + 1 },
            ],
            change: { payee: "Lote" },
          }),
        );
        await step(() => app.ledger.batchUndo(v, batchId));
        const linked = await step(() =>
          app.ledger.linkTransfer(v, {
            outflowId: out.id,
            inflowId: inn.id,
            outflowVersion: out.version,
            inflowVersion: inn.version,
          }),
        );
        await step(() => app.ledger.unlinkTransfer(v, linked.id));
        const last = await app.ledger.get(v, two.id);
        await step(() =>
          app.ledger.remove(v, two.id, { version: last.version }),
        );
        const summary = await app.ledger.query(v, {});
        return { sent, totals: summary.totals };
      };
      const partial = await scenario(build());
      const full = await scenario(build(pool, whole));
      expect(partial).toEqual(full);
      expect(partial.totals).toBeDefined();
      expect(partial.sent.every((changes) => changes.length > 1)).toBe(true);
    });

    it("fails, writing nothing, when a command reads what it did not declare", async () => {
      const app = build();
      const account = await app.accounts.create(s, details, randomUUID());
      const created = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id),
      });
      const write = await workspace.authorize(s, "ledger:write");
      const read = await workspace.authorize(s, "ledger:read");
      const before = await app.ledgerRepo.readLedger(read);
      const attempts: ((state: LedgerState) => unknown)[] = [
        (state) => state.labels,
        (state) => state.entries.length,
        (state) => state.entries.map((item) => item.id),
        (state) => [...state.entries],
        (state) => state.entries[0],
        (state) => state.entries.filter((item) => item.amount === "1.00"),
        (state) => state.entries.some((item) => item.payee === ""),
        (state) => (state.imports = []),
      ];
      for (const attempt of attempts)
        await expect(
          app.ledgerRepo.changeLedger(
            write,
            (state) => {
              state.entries.find((item) => item.id === created.id)!.notes =
                "não pode ficar";
              return attempt(state);
            },
            { needs: { entries: { ids: [created.id] } } },
          ),
        ).rejects.toThrow("Persistence unavailable");
      expect(await app.ledgerRepo.readLedger(read)).toEqual(before);
    });

    it("counts every live entry for the limit, opening none of them", async () => {
      const app = build();
      const full = workspace.start().token;
      const { tenantId, actorId } = await workspace.authorize(
        full,
        "accounts:read",
      );
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [tenantId, actorId],
      );
      const account = await app.accounts.create(full, details, randomUUID());
      const fill = (count: number, extra: object) =>
        admin.query(
          "INSERT INTO vintilha.ledger_entries(tenant_id, id, version, data, secret, account_id) SELECT $1, gen_random_uuid(), 1, $2::jsonb, 'cannot be opened', $3 FROM generate_series(1, $4)",
          [
            tenantId,
            JSON.stringify({
              accountId: account.id,
              date: "2026-01-01",
              ...extra,
            }),
            account.id,
            count,
          ],
        );
      await fill(entryCapacity - 1, {});
      await fill(5, { deletedAt: "2026-01-02T00:00:00Z" });
      const create = () =>
        app.ledger.create(full, {
          requestId: randomUUID(),
          details: entry(account.id),
        });
      const last = await create();
      await expect(create()).rejects.toMatchObject({ code: "capacity" });
      await app.ledger.remove(full, last.id, { version: last.version });
      await create();
    });

    it("keeps an invoice from being paid twice by requests at the same time", async () => {
      const parallel = new Pool({ connectionString: webUrl, max: 4 });
      pools.push(parallel);
      const app = build(parallel);
      const account = await app.accounts.create(s, details, randomUUID());
      const card = await cardOwing(app, s, "100.00", 1);
      const pay = () =>
        app.cards.pay(s, card.id, {
          requestId: randomUUID(),
          cycle: "2026-11",
          accountId: account.id,
          date: "2026-11-12",
          amount: "60.00",
        });
      const results = await Promise.allSettled([pay(), pay(), pay()]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    });

    it("pays an expected occurrence once, whole or not at all, and only in its own space", async () => {
      const parallel = new Pool({ connectionString: webUrl, max: 4 });
      pools.push(parallel);
      const app = build(parallel);
      const account = await app.accounts.create(s, details, randomUUID());
      const recurrence = await app.planning.createRecurrence(s, {
        name: "Conta disputada",
        kind: "expense",
        amount: "80.00",
        amountType: "fixed",
        unit: "month",
        interval: 1,
        startDate: "2026-11-05",
        endDate: null,
        accountId: account.id,
        categoryId: null,
        active: true,
      });
      const pay = (session = s) =>
        app.planning.payOccurrence(session, recurrence.id, {
          requestId: randomUUID(),
          date: "2026-11-05",
        });
      const written = async () =>
        (await app.ledger.query(s, { accountId: account.id })).entries.length;
      const context = await workspace.authorize(s, "planning:write");
      await expect(
        app.repos.planningRepo.changeWithLedger(
          context,
          await workspace.authorize(s, "ledger:write"),
          (state, ledger) => {
            payOccurrence(
              state,
              ledger,
              {
                id: recurrence.id,
                body: { requestId: randomUUID(), date: "2026-11-05" },
                accounts: [account],
                tenantId: context.tenantId,
              },
              { now: "2026-11-10T12:00:00.000Z", newId: randomUUID },
            );
            throw new ApplicationFailure("conflict");
          },
        ),
      ).rejects.toMatchObject({ code: "conflict" });
      expect(await written()).toBe(0);
      const results = await Promise.allSettled([pay(), pay(), pay()]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await written()).toBe(1);
      const { links } = await app.planning.getRecurrence(s, recurrence.id);
      expect(links).toHaveLength(1);
      await expect(pay(h)).rejects.toMatchObject({ code: "notFound" });
    });

    it("loads nothing of another tenant, whatever a command declares", async () => {
      const app = build();
      const account = await app.accounts.create(s, details, randomUUID());
      const mine = await app.ledger.create(s, {
        requestId: randomUUID(),
        details: entry(account.id),
      });
      const foreign = workspace.start().token;
      const context = await workspace.authorize(foreign, "ledger:write");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
      await expect(
        app.ledger.update(foreign, mine.id, {
          version: mine.version,
          details: entry(account.id),
        }),
      ).rejects.toMatchObject({ code: "notFound" });
      await expect(
        app.ledger.remove(foreign, mine.id, { version: mine.version }),
      ).rejects.toMatchObject({ code: "notFound" });
      expect((await app.ledger.get(s, mine.id)).version).toBe(mine.version);
    });

    it("rebuilds from the synced collections exactly the state every read model receives on the server", async () => {
      const app = build();
      const tenantId = await tenantOf(s);
      const all = Object.keys(syncCollections).join(",");
      const synced = (await app.sync.snapshot(s, { collections: all }))
        .collections as Record<string, Record<string, unknown>[]>;
      const ctx = (capability: AccountCapability) =>
        workspace.authorize(s, capability);
      const sorted = (value: unknown) =>
        Object.fromEntries(
          Object.entries(
            JSON.parse(JSON.stringify(value)) as Record<string, unknown>,
          ).map(([key, list]) => [
            key,
            Array.isArray(list)
              ? [...list].sort((a, b) =>
                  String(a.id).localeCompare(String(b.id)),
                )
              : list,
          ]),
        );
      const ledger = await app.ledgerRepo.readLedger(
        await ctx("ledger:read"),
        undefined,
        ["imports"],
      );
      const { requests, ...stored } = ledger;
      void requests;
      // Revisions are the one thing the copy does not receive.
      const ledgerState = {
        ...stored,
        entries: stored.entries.map((item) => ({ ...item, history: [] })),
      };
      expect(
        sorted({
          entries: (synced["ledger.entries"] as unknown as EntryRecord[]).map(
            (record) => entryFromRecord(record, tenantId),
          ),
          labels: synced["ledger.labels"],
          rules: synced["ledger.rules"],
          views: synced["ledger.views"],
          batches: synced["ledger.batches"],
          rates: synced["ledger.rates"],
          dismissals: synced["ledger.reviewDismissals"],
          attachments: synced["ledger.attachments"],
          reconciliations: synced["ledger.reconciliations"],
          imports: synced["ledger.imports"],
        }),
      ).toEqual(sorted(ledgerState));
      expect(
        sorted({
          references: (
            synced[
              "balances.references"
            ] as unknown as BalancesState["references"]
          ).map(toBalanceReference),
        }),
      ).toEqual(
        sorted({
          references: await app.repos.balanceRepo.list(
            await ctx("balances:read"),
          ),
        }),
      );
      expect(
        sorted({
          cards: synced["cards.cards"],
          charges: synced["cards.charges"],
          obligations: synced["cards.obligations"],
        }),
      ).toEqual(sorted(await app.repos.cardRepo.read(await ctx("cards:read"))));
      expect(
        sorted({
          budgets: synced["planning.budgets"],
          goals: synced["planning.goals"],
          recurrences: synced["planning.recurrences"],
          scenarios: synced["planning.scenarios"],
          dismissals: synced["planning.dismissals"],
          envelopes: synced["planning.envelopes"],
        }),
      ).toEqual(
        sorted(await app.repos.planningRepo.read(await ctx("planning:read"))),
      );
      expect(
        sorted(
          investmentsFromStored({
            assets: synced["investments.assets"],
            declarations: synced["investments.declarations"],
            quotes: synced["investments.quotes"],
            incomes: synced["investments.incomes"],
            items: synced["investments.netWorthItems"],
            operations: synced["investments.operations"],
            events: synced["investments.events"],
          } as unknown as InvestmentsState),
        ),
      ).toEqual(
        sorted(
          await app.repos.investmentRepo.read(await ctx("investments:read")),
        ),
      );
      expect(
        sorted({
          expenses: synced["sharing.expenses"]!.map((item) =>
            openSharing(item as never),
          ),
          obligations: synced["sharing.obligations"]!.map((item) =>
            openSharing(item as never),
          ),
        }),
      ).toEqual(
        sorted(await app.repos.sharingRepo.read(await ctx("sharing:read"))),
      );
      const reports = await app.repos.reportsRepo.read(
        await ctx("reports:read"),
      );
      expect(
        sorted({
          versions: synced["reports.versions"],
          schedules: synced["reports.schedules"],
          closings: synced["reports.closings"],
        }),
      ).toEqual(
        sorted({
          // Report content stays online-only: everything else matches.
          versions: reports.versions.map(({ document, ...rest }) => {
            void document;
            return rest;
          }),
          schedules: reports.schedules,
          closings: reports.closings,
        }),
      );
      expect(
        sorted({
          notifications: synced["notifications.notifications"],
          preferences: synced["notifications.preferences"],
        }),
      ).toEqual(
        sorted(
          await app.repos.notificationsRepo.read(
            await ctx("notifications:read"),
          ),
        ),
      );
    });

    it("erases the log and the cursor with the tenant", async () => {
      const u = workspace.start().token;
      const context = await workspace.authorize(u, "accounts:read");
      await admin.query(
        "INSERT INTO vintilha.tenants(id, owner_user_id) VALUES ($1, $2)",
        [context.tenantId, context.actorId],
      );
      const app = build();
      await app.accounts.create(u, details, randomUUID());
      expect(await changesOf(context.tenantId)).toHaveLength(1);
      await admin.query("DELETE FROM vintilha.tenants WHERE id=$1", [
        context.tenantId,
      ]);
      expect(await changesOf(context.tenantId)).toEqual([]);
      expect(await cursorOf(context.tenantId)).toBe(0);
    });
  });
});

describe("persistent worker, service authorization and protected report files", () => {
  let first: Awaited<ReturnType<typeof workerPerson>>,
    second: Awaited<ReturnType<typeof workerPerson>>;
  let eligibility: PostgresWorkerEligibility;
  let eligibilityPool: Pool;
  const taskKeys = () => new TenantKeys(keys);
  const scoped = (owner: AccessContext, task: TaskType) => {
    const access = new WorkerAccess(owner, task, eligibility);
    const database = new TenantDatabase(workerPool, access, (tx, context) =>
      eligibility.hold(tx, context),
    );
    return {
      access,
      database,
      services: financialServices(access, database, taskKeys()),
    };
  };
  beforeAll(async () => {
    // Earlier tests intentionally corrupt private rows. Their fixtures are not eligible for this
    // worker scenario; each owner below is provisioned with its own clean financial workspace.
    await admin.query(
      "UPDATE vintilha_identity.access_accounts SET blocked=true WHERE role='participant'",
    );
    first = await workerPerson();
    second = await workerPerson();
    eligibilityPool = new Pool({ connectionString: workerUrl, max: 2 });
    pools.push(eligibilityPool);
    eligibility = new PostgresWorkerEligibility(eligibilityPool);
  });
  it("reports the health of its own instance even when another replica is healthy", async () => {
    const stale = randomUUID(),
      fresh = randomUUID();
    await admin.query(
      "INSERT INTO vintilha_jobs.instances(id,heartbeat_at,dispatched_at) VALUES($1,now()-interval '10 minutes',now()-interval '10 minutes'),($2,now(),now())",
      [stale, fresh],
    );
    try {
      expect(await workerInstanceHealthy(workerPool, fresh)).toBe(true);
      expect(await workerInstanceHealthy(workerPool, stale)).toBe(false);
      expect(await workerInstanceHealthy(workerPool, randomUUID())).toBe(false);
    } finally {
      await admin.query(
        "DELETE FROM vintilha_jobs.instances WHERE id=ANY($1::uuid[])",
        [[stale, fresh]],
      );
    }
  });
  it("aborts a storage request that never receives a response", async () => {
    const server = createServer((request) => {
      request.resume();
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("No temporary test port");
    const storage = new S3ObjectStorage(
      {
        endpoint: `http://127.0.0.1:${address.port}`,
        region: "us-east-1",
        bucket: "synthetic-timeout",
        accessKeyId: "synthetic-access-key",
        secretAccessKey: "synthetic-secret-key",
        forcePathStyle: true,
      },
      { timeoutMs: 50, maxAttempts: 1 },
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        storage
          .put("synthetic", new Uint8Array([1]), "application/octet-stream")
          .then(
            () => "resolved",
            () => "rejected",
          ),
        new Promise<string>((done) => {
          timer = setTimeout(() => done("still waiting"), 500);
        }),
      ]);
      expect(result).toBe("rejected");
    } finally {
      clearTimeout(timer);
      storage.close();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
    }
  });
  it("discovers only eligible opaque IDs, with no identity table or operational role access", async () => {
    expect(await eligibility.targets()).toEqual(
      expect.arrayContaining([first.owner, second.owner]),
    );
    const ordered = (await eligibility.targets()).sort((a, b) =>
      a.tenantId.localeCompare(b.tenantId),
    );
    expect(await eligibility.targets(ordered[0]!.tenantId)).toEqual([
      ordered[1],
    ]);
    await expect(
      workerPool.query("SELECT * FROM vintilha_identity.records"),
    ).rejects.toThrow();
    await expect(
      pool.query(
        "SELECT * FROM vintilha_jobs.targets('00000000-0000-0000-0000-000000000000',100)",
      ),
    ).rejects.toThrow();
    await expect(
      workerPool.query("CREATE TABLE vintilha_queue.unsafe(id integer)"),
    ).rejects.toThrow();
    await expect(
      workerPool.query(
        "UPDATE vintilha_queue.version SET flow_on = vintilha_queue.job_now(), monitor_backoff_on = NULL RETURNING flow_on",
      ),
    ).resolves.toMatchObject({ rowCount: 1 });
    await expect(
      workerPool.query("DELETE FROM vintilha_queue.job_dependency WHERE false"),
    ).resolves.toMatchObject({ rowCount: 0 });
    await expect(
      workerPool.query(
        "DELETE FROM vintilha_queue.instance WHERE id IN (SELECT id FROM vintilha_queue.instance WHERE false FOR UPDATE SKIP LOCKED)",
      ),
    ).resolves.toMatchObject({ rowCount: 0 });
    await expect(
      workerPool.query("SET ROLE vintilha_migrator"),
    ).rejects.toThrow();
    const boss = new PgBoss({
      connectionString: workerUrl,
      schema: "vintilha_queue",
      migrate: false,
      reindex: false,
      supervise: false,
      schedule: false,
      registerInstance: false,
    });
    boss.on("error", () => {});
    try {
      await boss.start();
      await expect(boss.createQueue("unauthorized.new")).rejects.toThrow();
    } finally {
      await boss.stop();
    }
  });
  it("generates scheduled versions concurrently without a user session, once per due occurrence", async () => {
    const today = todayInBrazil();
    const item = await first.services.reports.createSchedule(first.cookie, {
      type: "summary",
      frequency: "weekly",
      nextRun: today,
    });
    const one = scoped(first.owner, "reports.refresh"),
      two = scoped(first.owner, "reports.refresh");
    await Promise.all([
      one.services.reports.runDue(undefined),
      two.services.reports.runDue(undefined),
    ]);
    const versions = await first.services.reports.versions(first.cookie);
    expect(versions).toHaveLength(1);
    expect(versions[0]!.origin).toBe("schedule");
    await expect(one.services.reports.runDue(undefined)).resolves.toEqual([]);
    expect(
      (await first.services.reports.schedules(first.cookie))[0]!.nextRun,
    ).not.toBe(item.nextRun);
    expect(await second.services.reports.versions(second.cookie)).toEqual([]);
    await expect(
      one.access.authorize(undefined, "accounts:write"),
    ).rejects.toMatchObject({ code: "forbidden" });
    const wrong = scoped(
      { ...first.owner, tenantId: second.owner.tenantId },
      "reports.refresh",
    );
    await expect(
      wrong.services.reports.versions(undefined),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
  it("revalidates eligibility and serializes a financial commit with account blocking", async () => {
    const task = scoped(first.owner, "reports.refresh");
    const context = await task.access.authorize(undefined, "reports:read");
    let release!: () => void, entered!: () => void;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const locked = new Promise<void>((done) => {
      entered = done;
    });
    const transaction = task.database.run(context, "reports:read", async () => {
      entered();
      await gate;
    });
    await locked;
    let blocked = false;
    const revocation = admin
      .query(
        "UPDATE vintilha_identity.access_accounts SET blocked=true WHERE user_id=$1",
        [first.owner.actorId],
      )
      .then(() => {
        blocked = true;
      });
    await new Promise((done) => setTimeout(done, 30));
    expect(blocked).toBe(false);
    release();
    await transaction;
    await revocation;
    await expect(
      task.access.verify(context, "reports:read"),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(await eligibility.targets()).not.toContainEqual(first.owner);
    await admin.query(
      "UPDATE vintilha_identity.access_accounts SET blocked=false,must_change_password=true WHERE user_id=$1",
      [first.owner.actorId],
    );
    await expect(eligibility.verify(first.owner)).rejects.toMatchObject({
      code: "forbidden",
    });
    await admin.query(
      "UPDATE vintilha_identity.access_accounts SET must_change_password=false WHERE user_id=$1",
      [first.owner.actorId],
    );
    expect(
      (await workerPool.query("SELECT * FROM vintilha.report_versions")).rows,
    ).toEqual([]);
  });
  it("claims files once, fences expired attempts, isolates their status and makes failure explicit", async () => {
    const report = await first.services.reports.saveVersion(first.cookie, {
      type: "summary",
      from: "2026-10-01",
      to: "2026-10-31",
    });
    const write = await first.access.authorize(first.cookie, "reports:write");
    const repository = new PostgresReportFiles(first.database);
    const file = await repository.request(write, report.id, "en");
    expect((await repository.request(write, report.id, "en")).id).toBe(file.id);
    const task = scoped(first.owner, "reports.pdf"),
      files = new PostgresReportFiles(task.database);
    const context = await task.access.authorize(undefined, "reports:write");
    const [a, b] = await Promise.all([
      files.claim(context, file.id),
      files.claim(context, file.id),
    ]);
    const original = a ?? b;
    expect([a, b].filter(Boolean)).toHaveLength(1);
    const other = new PostgresReportFiles(second.database);
    const otherRead = await second.access.authorize(
      second.cookie,
      "reports:read",
    );
    expect(await other.find(otherRead, report.id, "en")).toBeNull();
    const upload = vi.fn(async () => {});
    await admin.query(
      "UPDATE vintilha.report_files SET lease_until=now()-interval '1 second' WHERE id=$1",
      [file.id],
    );
    const replacement = await files.claim(context, file.id);
    expect(replacement).toBeTruthy();
    expect(await files.publish(context, original!, upload)).toBe(false);
    expect(upload).not.toHaveBeenCalled();
    await files.fail(context, replacement!);
    const last = await files.claim(context, file.id);
    await files.fail(context, last!);
    const read = await task.access.authorize(undefined, "reports:read");
    expect((await files.find(read, report.id, "en"))!.status).toBe("failed");
    const retry = await repository.request(write, report.id, "en");
    expect(retry.status).toBe("pending");
    const resumed = await files.claim(context, file.id);
    await files.publish(context, resumed!, upload);
    expect(upload).toHaveBeenCalledOnce();
    // Unmodified domain identity persists beyond queue/history cleanup.
    expect((await repository.request(write, report.id, "en")).id).toBe(file.id);
    expect(await files.claim(context, file.id)).toBeNull();
  });
  it("expires report PDFs and retries object cleanup without deleting a regenerated PDF", async () => {
    const report = await first.services.reports.saveVersion(first.cookie, {
      type: "summary",
      from: "2026-08-01",
      to: "2026-08-31",
    });
    const task = scoped(first.owner, "reports.pdf");
    const repository = new PostgresReportFiles(task.database);
    const objects = new Map<string, Uint8Array>();
    const service = new ReportFiles(
      task.access,
      repository,
      task.services.reports,
      {
        put: async (key, bytes) => {
          objects.set(key, bytes);
        },
        get: async (key) => objects.get(key)!,
        delete: async (key) => {
          objects.delete(key);
        },
      },
      {
        seal: async (_context, _id, bytes) => bytes,
        open: async (_context, _id, bytes) => bytes,
      },
      { render: async () => Buffer.from("%PDF- synthetic") },
      formatWorkerPdf,
    );
    const { id } = await service.request(undefined, report.id, {
      locale: "en",
    });
    await service.generate(id);
    const original = await service.status(undefined, report.id, "en");
    expect(original).toMatchObject({
      status: "ready",
      expiresAt: expect.any(String),
    });
    const completed = await admin.query(
      "SELECT extract(epoch FROM expires_at - completed_at)::int AS seconds FROM vintilha.report_files WHERE id=$1",
      [id],
    );
    expect(completed.rows[0].seconds).toBe(7 * 24 * 60 * 60);
    expect(
      (
        await workerPool.query(
          "SELECT * FROM vintilha_jobs.expiring_report_objects WHERE file_id=$1",
          [id],
        )
      ).rows,
    ).toEqual([]);
    await expect(
      pool.query("SELECT * FROM vintilha_jobs.expiring_report_objects"),
    ).rejects.toMatchObject({ code: "42501" });

    await admin.query(
      "UPDATE vintilha.report_files SET expires_at=now()-interval '1 second' WHERE id=$1",
      [id],
    );
    expect(await service.status(undefined, report.id, "en")).toEqual({
      id: null,
      status: "missing",
    });
    await expect(
      service.download(undefined, report.id, "en"),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(
      await service.request(undefined, report.id, { locale: "en" }),
    ).toMatchObject({ id, status: "pending" });
    await service.generate(id);
    const replacement = await service.status(undefined, report.id, "en");
    expect(replacement).toMatchObject({ id, status: "ready" });
    expect(replacement).not.toMatchObject({
      objectId: "objectId" in original && original.objectId,
    });

    const deleteObject = vi.fn(async (key: string) => {
      objects.delete(key);
    });
    deleteObject.mockRejectedValueOnce(new Error("Synthetic storage outage"));
    await admin.query(
      "UPDATE vintilha_identity.access_accounts SET blocked=true WHERE user_id=$1",
      [first.owner.actorId],
    );
    try {
      await expect(
        purgeExpiredReportObjects(workerPool, { delete: deleteObject }),
      ).rejects.toThrow("Report cleanup incomplete");
      await purgeExpiredReportObjects(workerPool, { delete: deleteObject });
      await purgeExpiredReportObjects(workerPool, { delete: deleteObject });
      const key = `tenants/${first.owner.tenantId}/reports/${id}/${"objectId" in original && original.objectId}`;
      expect(deleteObject.mock.calls).toEqual([[key], [key]]);
      expect(objects.has(key)).toBe(false);
      expect(objects.size).toBe(1);
    } finally {
      await admin.query(
        "UPDATE vintilha_identity.access_accounts SET blocked=false WHERE user_id=$1",
        [first.owner.actorId],
      );
    }
    expect(await service.download(undefined, report.id, "en")).toMatchObject({
      bytes: Buffer.from("%PDF- synthetic"),
    });
  });

  it("renders real localized PDFs to private RustFS using a separate report-file key purpose", async () => {
    const storage = objectStorageApplication()!;
    const native = await first.services.reports.saveVersion(first.cookie, {
      type: "summary",
      from: "2026-10-01",
      to: "2026-10-31",
    });
    const task = scoped(first.owner, "reports.pdf"),
      fileKeys = new TenantKeys(keys, {
        purpose: "report-files",
        maxPlaintextBytes: 10 * 1024 * 1024,
      });
    const cipher = new TenantObjectCipher(task.database, fileKeys, {
      purpose: "report-pdf-v1",
      read: "reports:read",
      write: "reports:write",
    });
    const service = new ReportFiles(
      task.access,
      new PostgresReportFiles(task.database),
      task.services.reports,
      storage,
      cipher,
      new ChromiumPdfRenderer(
        process.env.PLAYWRIGHT_CHANNEL ??
          (process.platform === "darwin" ? "chrome" : undefined),
      ),
      formatWorkerPdf,
    );
    try {
      const requested = await service.request(undefined, native.id, {
        locale: "pt-BR",
      });
      await service.generate(requested.id);
      await service.generate(requested.id);
      const ready = await service.status(undefined, native.id, "pt-BR");
      expect(ready.status).toBe("ready");
      expect("objectId" in ready && ready.objectId).toBeTruthy();
      const objectId = "objectId" in ready ? ready.objectId! : "";
      const encrypted = await storage.get(
        reportFileKey(first.owner, requested.id, objectId),
      );
      expect(Buffer.from(encrypted).toString()).not.toContain("%PDF");
      const result = await service.download(undefined, native.id, "pt-BR");
      expect(Buffer.from(result.bytes).subarray(0, 5).toString()).toBe("%PDF-");
      expect(
        (
          await admin.query(
            "SELECT purpose FROM vintilha.data_keys WHERE tenant_id=$1 AND purpose='report-files'",
            [first.owner.tenantId],
          )
        ).rowCount,
      ).toBe(1);
      await mkdir(resolve("test-results"), { recursive: true });
      await writeFile(resolve("test-results/worker-report.pdf"), result.bytes);
      const other = scoped(second.owner, "reports.pdf");
      await expect(
        new ReportFiles(
          other.access,
          new PostgresReportFiles(other.database),
          other.services.reports,
          storage,
          cipher,
        ).status(undefined, native.id, "pt-BR"),
      ).rejects.toMatchObject({ code: "notFound" });
      const anonymous = await fetch(
        `${process.env.OBJECT_STORAGE_ENDPOINT}/${process.env.OBJECT_STORAGE_BUCKET}/${reportFileKey(first.owner, requested.id, objectId)}`,
      );
      expect(anonymous.status).toBe(403);
    } finally {
      storage.close();
      fileKeys.clear();
    }
  }, 45000);
  it("runs persistent jobs after restarting a real worker and updates alerts without opening the center", async () => {
    const account = await first.services.accounts.create(first.cookie, {
      ...details,
      nickname: "Conta sintética worker",
    });
    await first.services.ledger.create(first.cookie, {
      requestId: randomUUID(),
      details: {
        kind: "expense",
        amount: "123.45",
        currency: "BRL",
        accountId: account.id,
        destinationAccountId: null,
        date: todayInBrazil(),
        destinationDate: null,
        description: "Despesa sintética sem categoria",
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      },
    });
    const requested = await first.services.reports.createSchedule(
      first.cookie,
      { type: "categories", frequency: "weekly", nextRun: todayInBrazil() },
    );
    const workerEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      VINTILHA_APP_ENABLED: "true",
      DATABASE_WORKER_URL: workerUrl,
      ENCRYPTION_KEY_PROVIDER: "local",
      LOCAL_KEK_PATH: join(directory, "key"),
      WORKER_DISPATCH_INTERVAL_MS: "1000",
    };
    let worker = await startWorker(workerEnv);
    try {
      await expect
        .poll(
          async () => {
            const rows = await first.services.reports.versions(first.cookie);
            return rows.filter((row) => row.type === "categories").length;
          },
          { timeout: 12000, interval: 100 },
        )
        .toBe(1);
      await expect
        .poll(() => first.services.notifications.unread(first.cookie), {
          timeout: 12000,
          interval: 100,
        })
        .toBeGreaterThan(0);
      await first.services.notifications.markRead(first.cookie, "all");
      await worker.stop();
      worker = await startWorker(workerEnv);
      await worker.dispatch();
      expect(
        (await first.services.reports.versions(first.cookie)).filter(
          (row) => row.type === "categories",
        ),
      ).toHaveLength(1);
      expect(
        (await first.services.reports.schedules(first.cookie)).find(
          (row) => row.id === requested.id,
        )!.nextRun,
      ).not.toBe(requested.nextRun);
      expect(await first.services.notifications.unread(first.cookie)).toBe(0);
      const outputs = await admin.query(
        "SELECT data,output FROM vintilha_queue.job WHERE data->>'tenantId'=$1",
        [first.owner.tenantId],
      );
      expect(JSON.stringify(outputs.rows)).not.toContain("123.45");
      expect(JSON.stringify(outputs.rows)).not.toContain("Despesa sintética");
    } finally {
      await worker.stop();
    }
  }, 30000);
  it("tells that a PDF is ready as soon as it is, not on the next round", async () => {
    const person = await workerPerson();
    const { services, cookie } = person;
    const report = await services.reports.saveVersion(cookie, {
      type: "summary",
      from: "2026-10-01",
      to: "2026-10-31",
    });
    const file = await new PostgresReportFiles(person.database).request(
      await person.access.authorize(cookie, "reports:write"),
      report.id,
      "pt-BR",
    );
    const storage = Object.fromEntries(
      Object.entries(process.env).filter(([name]) =>
        name.startsWith("OBJECT_STORAGE_"),
      ),
    );
    const worker = await startWorker({
      ...storage,
      NODE_ENV: "test",
      VINTILHA_APP_ENABLED: "true",
      DATABASE_WORKER_URL: workerUrl,
      ENCRYPTION_KEY_PROVIDER: "local",
      LOCAL_KEK_PATH: join(directory, "key"),
      PLAYWRIGHT_CHANNEL:
        process.env.PLAYWRIGHT_CHANNEL ??
        (process.platform === "darwin" ? "chrome" : undefined),
      // The next round is a minute away, longer than this test waits.
      WORKER_DISPATCH_INTERVAL_MS: "60000",
    });
    try {
      await expect
        .poll(
          async () =>
            (
              await services.repositories.notifications.read(
                await person.access.authorize(cookie, "notifications:read"),
              )
            ).notifications.map(({ key }) => key),
          { timeout: 40000, interval: 200 },
        )
        .toContain(`report-pdf:${file.id}`);
    } finally {
      await worker.stop();
    }
  }, 60000);
  it("recomputes alerts only when something changed, with the same alerts as reading every time", async () => {
    const person = await workerPerson();
    const { services, cookie, owner } = person;
    const account = await services.accounts.create(cookie, {
      ...details,
      nickname: "Conta sintética de avisos",
    });
    await services.balances.setReference(cookie, account.id, {
      version: null,
      date: todayInBrazil(),
      amount: "10.00",
      note: "",
    });
    const spend = (amount: string) =>
      services.ledger.create(cookie, {
        requestId: randomUUID(),
        details: {
          kind: "expense",
          amount,
          currency: "BRL",
          accountId: account.id,
          destinationAccountId: null,
          date: todayInBrazil(),
          destinationDate: null,
          description: "Despesa sintética sem categoria",
          payee: "",
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted",
        },
      });
    await spend("50.00");
    const clock = { now: 0, day: todayInBrazil() };
    const marks = new RefreshMarks({
      now: () => clock.now,
      today: () => clock.day,
    });
    const run = () => {
      const task = notificationRefresh(
        owner,
        workerPool,
        eligibility,
        taskKeys(),
      );
      return marks.run(owner.tenantId, task.position, task.refresh);
    };
    const alerts = async () =>
      (
        await services.repositories.notifications.read(
          await person.access.authorize(cookie, "notifications:read"),
        )
      ).notifications
        .map(({ key, type, signature, params, resolvedAt }) => ({
          key,
          type,
          signature,
          params,
          open: !resolvedAt,
        }))
        .sort((a, b) => a.key.localeCompare(b.key));
    expect(await run()).toBe("computed");
    const first = await alerts();
    expect(first.map((item) => item.key)).toEqual(
      expect.arrayContaining(["review", "shortfall"]),
    );
    expect(await run()).toBe("skipped");
    // Reading each area every time, as any other caller does, finds nothing different.
    await scoped(owner, "notifications.refresh").services.notifications.refresh(
      undefined,
    );
    expect(await alerts()).toEqual(first);
    expect(await run()).toBe("skipped");
    await spend("1.00");
    expect(await run()).toBe("computed");
    expect(
      (await alerts()).find((item) => item.key === "review")!.signature,
    ).not.toBe(first.find((item) => item.key === "review")!.signature);
    clock.day = "2099-01-01";
    expect(await run()).toBe("computed");
    // A blocked person is refused even when there would be nothing to compute.
    const block = (blocked: boolean) =>
      admin.query(
        "UPDATE vintilha_identity.access_accounts SET blocked=$2 WHERE user_id=$1",
        [owner.actorId, blocked],
      );
    await block(true);
    await expect(run()).rejects.toMatchObject({ code: "forbidden" });
    await block(false);
  });
  it("recovers a committed publication after its acknowledgement is lost without deleting the object", async () => {
    const storage = objectStorageApplication()!;
    const version = await first.services.reports.saveVersion(first.cookie, {
      type: "summary",
      from: "2026-09-01",
      to: "2026-09-30",
    });
    const task = scoped(first.owner, "reports.pdf"),
      repository = new PostgresReportFiles(task.database);
    const fileKeys = new TenantKeys(keys, {
      purpose: "report-files",
      maxPlaintextBytes: 10 * 1024 * 1024,
    });
    const publish = repository.publish.bind(repository);
    vi.spyOn(repository, "publish").mockImplementation(async (...args) => {
      await publish(...args);
      throw new Error("Synthetic lost commit acknowledgement");
    });
    const service = new ReportFiles(
      task.access,
      repository,
      task.services.reports,
      storage,
      new TenantObjectCipher(task.database, fileKeys, {
        purpose: "report-pdf-v1",
        read: "reports:read",
        write: "reports:write",
      }),
      { render: async () => new Uint8Array([37, 80, 68, 70, 45]) },
      formatWorkerPdf,
    );
    try {
      const request = await service.request(undefined, version.id, {
        locale: "en",
      });
      await expect(service.generate(request.id)).resolves.toBeUndefined();
      expect((await service.status(undefined, version.id, "en")).status).toBe(
        "ready",
      );
      expect(
        (await service.download(undefined, version.id, "en")).bytes,
      ).toEqual(Buffer.from([37, 80, 68, 70, 45]));
    } finally {
      storage.close();
      fileKeys.clear();
    }
  });
  it("erases file metadata by cascade and keeps only an opaque prefix for repeated cleanup", async () => {
    await admin.query("DELETE FROM vintilha.tenants WHERE id=$1", [
      second.owner.tenantId,
    ]);
    expect(
      (
        await admin.query(
          "SELECT space_id FROM vintilha_jobs.erased_spaces WHERE space_id=$1",
          [second.owner.tenantId],
        )
      ).rowCount,
    ).toBe(1);
    await expect(eligibility.verify(second.owner)).resolves.toBeUndefined();
    // Identity discovery is only a candidate source: the authoritative financial ownership check
    // still rejects a space removed concurrently, even before its identity row is removed.
    await expect(
      scoped(second.owner, "reports.refresh").services.reports.versions(
        undefined,
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(
      (
        await admin.query(
          "SELECT * FROM vintilha.report_files WHERE tenant_id=$1",
          [second.owner.tenantId],
        )
      ).rows,
    ).toEqual([]);
  });
});

describe("transactional e-mail outbox and worker", () => {
  // A double on loopback stands for the provider. Nothing here can reach a real one.
  const received: { headers: Record<string, unknown>; body: string }[] = [];
  let answer: { status: number; body: unknown; hold?: boolean } = {
    status: 201,
    body: { messageId: "<synthetic@relay.invalid>" },
  };
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const json = (status: number, value: unknown) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(value));
      };
      if (request.url?.endsWith("/senders"))
        return json(200, {
          senders: [{ email: "remetente@synthetic.invalid", active: true }],
        });
      if (request.url?.endsWith("/senders/domains"))
        return json(200, {
          domains: [
            {
              domain_name: "synthetic.invalid",
              authenticated: true,
              verified: false,
            },
          ],
          total_pages: 1,
        });
      received.push({ headers: request.headers, body });
      json(answer.status, answer.body);
    });
  });
  const apiKey = "xkeysib-synthetic-integration-key";
  const address = "destinatario-sintetico@synthetic.invalid";
  let baseUrl: string, tasks: Pool, operational: Pool;
  const workerEnv = (): NodeJS.ProcessEnv => ({
    NODE_ENV: "test",
    VINTILHA_APP_ENABLED: "true",
    DATABASE_WORKER_URL: workerUrl,
    ENCRYPTION_KEY_PROVIDER: "local",
    LOCAL_KEK_PATH: join(directory, "key"),
    WORKER_DISPATCH_INTERVAL_MS: "1000",
    EMAIL_PROVIDER: "brevo",
    BREVO_API_KEY: apiKey,
    BREVO_API_BASE_URL: baseUrl,
    EMAIL_FROM_ADDRESS: "remetente@synthetic.invalid",
    EMAIL_FROM_NAME: "Vintilha",
  });
  const scoped = (owner: AccessContext) => {
    const eligibility = new PostgresWorkerEligibility(operational);
    const access = new WorkerAccess(owner, "email.send", eligibility);
    const database = new TenantDatabase(tasks, access, (tx, context) =>
      eligibility.hold(tx, context),
    );
    const keysFor = new TenantKeys(keys, { purpose: "email-content" });
    return { access, database, keysFor };
  };
  const request = async (owner: AccessContext, key: string = randomUUID()) => {
    const { access, database, keysFor } = scoped(owner);
    return emailRequests(access, database, keysFor).request(undefined, {
      template: "diagnostic",
      locale: "pt-BR",
      to: { address, name: "Pessoa Sintética" },
      params: {},
      idempotencyKey: key,
    });
  };
  const deliver = async (owner: AccessContext, id: string) => {
    const { access, database, keysFor } = scoped(owner);
    return emailDelivery(
      access,
      database,
      keysFor,
      new BrevoEmailConnector({
        apiKey,
        baseUrl,
        sender: { address: "remetente@synthetic.invalid", name: "Vintilha" },
        replyTo: null,
      }),
    ).deliver(id);
  };
  const row = async (id: string) =>
    (
      await admin.query(
        "SELECT * FROM vintilha_jobs.email_messages WHERE id=$1",
        [id],
      )
    ).rows[0];
  const content = async (id: string) =>
    (
      await admin.query(
        "SELECT envelope FROM vintilha.email_contents WHERE message_id=$1",
        [id],
      )
    ).rows[0]?.envelope as string | undefined;
  beforeAll(async () => {
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const bound = server.address();
    if (!bound || typeof bound === "string") throw new Error("No test port");
    baseUrl = `http://127.0.0.1:${bound.port}/v3`;
    tasks = new Pool({ connectionString: workerUrl, max: 3 });
    operational = new Pool({ connectionString: workerUrl, max: 2 });
    pools.push(tasks, operational);
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  });

  it("keeps recipient and content sealed, and is idempotent by key", async () => {
    const { owner } = await workerPerson();
    const key = `chave-pessoal-${address}`;
    const first = await request(owner, key);
    const again = await request(owner, key);
    expect(first).toMatchObject({ state: "queued", created: true });
    expect(again).toEqual({ id: first.id, state: "queued", created: false });
    const stored = await row(first.id);
    const envelope = (await content(first.id))!;
    for (const value of [JSON.stringify(stored), envelope]) {
      expect(value).not.toContain(address);
      expect(value).not.toContain("Pessoa Sintética");
      expect(value).not.toContain("chave-pessoal");
    }
    expect(JSON.parse(envelope).format).toBe(2);
    const { rows } = await admin.query(
      "SELECT purpose FROM vintilha.data_keys WHERE tenant_id=$1",
      [owner.tenantId],
    );
    expect(rows.map((value) => value.purpose)).toContain("email-content");
    // The same key in another space is another message.
    const other = await workerPerson();
    const separate = await request(other.owner, key);
    expect(separate.id).not.toBe(first.id);
  });

  it("isolates content by RLS and gives the web role only the panel's columns", async () => {
    const first = await workerPerson();
    const second = await workerPerson();
    const message = await request(first.owner);
    const noContext = await workerPool.query(
      "SELECT message_id FROM vintilha.email_contents WHERE message_id=$1",
      [message.id],
    );
    expect(noContext.rows).toEqual([]);
    const client = await workerPool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('vintilha.tenant_id',$1,true)", [
        second.owner.tenantId,
      ]);
      expect(
        (
          await client.query(
            "SELECT message_id FROM vintilha.email_contents WHERE message_id=$1",
            [message.id],
          )
        ).rows,
      ).toEqual([]);
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
    for (const statement of [
      "SELECT envelope FROM vintilha.email_contents",
      "SELECT tenant_id FROM vintilha_jobs.email_messages",
      "SELECT actor_id FROM vintilha_jobs.email_messages",
      "SELECT idempotency_hash FROM vintilha_jobs.email_messages",
      "SELECT provider_message_id FROM vintilha_jobs.email_messages",
      "SELECT * FROM vintilha_jobs.email_messages",
      "INSERT INTO vintilha_jobs.email_messages(id) VALUES(gen_random_uuid())",
      "UPDATE vintilha_jobs.email_messages SET state='queued'",
      "DELETE FROM vintilha_jobs.email_messages",
      "UPDATE vintilha_jobs.email_control SET paused=true",
      "UPDATE vintilha_jobs.email_provider_state SET state='operational'",
    ])
      await expect(pool.query(statement), statement).rejects.toMatchObject({
        code: "42501",
      });
    // Another space cannot claim the message, whatever id it is given.
    await expect(deliver(second.owner, message.id)).resolves.toBe("skipped");
    expect((await row(message.id)).attempts).toBe(0);
  });

  it("refuses an ineligible owner and never reads the content for it", async () => {
    const { owner } = await workerPerson();
    const message = await request(owner);
    await migratorPool.query(
      "UPDATE vintilha_identity.access_accounts SET blocked=true WHERE user_id=$1",
      [owner.actorId],
    );
    await expect(deliver(owner, message.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    expect((await row(message.id)).state).toBe("queued");
  });

  it("records acceptance and erases the content", async () => {
    const { owner } = await workerPerson();
    received.length = 0;
    answer = {
      status: 201,
      body: { messageId: "<synthetic@relay.invalid>" },
    };
    const message = await request(owner);
    await expect(deliver(owner, message.id)).resolves.toBe("accepted");
    expect(await row(message.id)).toMatchObject({
      state: "accepted",
      attempts: 1,
      provider_message_id: "<synthetic@relay.invalid>",
      last_error: null,
    });
    expect(await content(message.id)).toBeUndefined();
    expect(received).toHaveLength(1);
    expect(received[0]!.headers["api-key"]).toBe(apiKey);
    expect(JSON.parse(received[0]!.body).to[0].email).toBe(address);
    // A late job for the same message finds nothing to do.
    await expect(deliver(owner, message.id)).resolves.toBe("skipped");
    expect(received).toHaveLength(1);
  });

  it("schedules a transient failure and closes a permanent one, keeping only a code", async () => {
    const { owner } = await workerPerson();
    answer = { status: 500, body: { message: `vazou ${address}` } };
    const transient = await request(owner);
    await expect(deliver(owner, transient.id)).resolves.toBe("retrying");
    const waiting = await row(transient.id);
    expect(waiting).toMatchObject({
      state: "retrying",
      attempts: 1,
      last_error: "provider-unavailable",
      ambiguous: true,
    });
    expect(new Date(waiting.next_attempt_at).getTime()).toBeGreaterThan(
      Date.now() + 20000,
    );
    expect(await content(transient.id)).toBeDefined();
    // Not due yet: another job cannot jump the backoff.
    await expect(deliver(owner, transient.id)).resolves.toBe("skipped");
    answer = {
      status: 400,
      body: { code: "invalid_parameter", message: `vazou ${address}` },
    };
    const permanent = await request(owner);
    await expect(deliver(owner, permanent.id)).resolves.toBe("failed");
    expect(await row(permanent.id)).toMatchObject({
      state: "failed",
      last_error: "invalid-request",
      retryable: false,
    });
    expect(await content(permanent.id)).toBeUndefined();
    expect(JSON.stringify(await row(permanent.id))).not.toContain("vazou");
  });

  it("stops at the attempt limit, even when the process dies on every attempt", async () => {
    const { owner } = await workerPerson();
    const message = await request(owner);
    await admin.query(
      "UPDATE vintilha_jobs.email_messages SET state='sending', attempts=5, lease_until=now()-interval '1 minute' WHERE id=$1",
      [message.id],
    );
    await expect(deliver(owner, message.id)).resolves.toBe("skipped");
    const operations = new PostgresEmailOperations(operational);
    expect(
      (await operations.due()).filter((item) => item.id === message.id),
    ).toEqual([]);
    await operations.sweep();
    expect(await row(message.id)).toMatchObject({
      state: "failed",
      last_error: "interrupted",
      retryable: false,
      ambiguous: true,
    });
    expect(await content(message.id)).toBeUndefined();
  });

  it("expires what waited too long and purges old history with its content", async () => {
    const { owner } = await workerPerson();
    const stale = await request(owner);
    const old = await request(owner);
    await admin.query(
      "UPDATE vintilha_jobs.email_messages SET requested_at=now()-interval '4 days' WHERE id=$1",
      [stale.id],
    );
    await admin.query(
      "UPDATE vintilha_jobs.email_messages SET state='failed', retryable=true, updated_at=now()-interval '31 days' WHERE id=$1",
      [old.id],
    );
    await new PostgresEmailOperations(operational).sweep();
    expect(await row(stale.id)).toMatchObject({
      state: "failed",
      last_error: "expired",
    });
    expect(await content(stale.id)).toBeUndefined();
    expect(await row(old.id)).toBeUndefined();
    expect(await content(old.id)).toBeUndefined();
  });

  it("repeats by hand only what was certainly refused, once, and drops old content", async () => {
    const { owner } = await workerPerson();
    answer = { status: 401, body: { code: "unauthorized" } };
    const refused = await request(owner);
    await expect(deliver(owner, refused.id)).resolves.toBe("failed");
    expect(await row(refused.id)).toMatchObject({
      last_error: "authentication",
      retryable: true,
    });
    expect(await content(refused.id)).toBeDefined();
    const panel = await readEmailPanel(pool);
    expect(panel.repeatableFailures).toBeGreaterThan(0);
    const retried = await pool.query(
      "SELECT vintilha_jobs.email_retry_failed(100) AS changed",
    );
    expect(retried.rows[0].changed).toBeGreaterThan(0);
    const twice = await pool.query(
      "SELECT vintilha_jobs.email_retry_failed(100) AS changed",
    );
    expect(twice.rows[0].changed).toBe(0);
    expect(await row(refused.id)).toMatchObject({
      state: "queued",
      attempts: 0,
      retryable: false,
    });
    answer = { status: 201, body: { messageId: "<ok@relay.invalid>" } };
    await expect(deliver(owner, refused.id)).resolves.toBe("accepted");
    // A repeatable failure keeps content for seven days, not for the whole history.
    answer = { status: 401, body: { code: "unauthorized" } };
    const aged = await request(owner);
    await deliver(owner, aged.id);
    await admin.query(
      "UPDATE vintilha_jobs.email_messages SET updated_at=now()-interval '8 days' WHERE id=$1",
      [aged.id],
    );
    await new PostgresEmailOperations(operational).sweep();
    expect(await content(aged.id)).toBeUndefined();
    expect(await row(aged.id)).toMatchObject({
      state: "failed",
      retryable: false,
    });
    answer = { status: 201, body: { messageId: "<ok@relay.invalid>" } };
  });

  it("holds everything while paused, and its switch reports only real changes", async () => {
    const { owner } = await workerPerson();
    const message = await request(owner);
    const set = async (target: boolean) =>
      (
        await pool.query("SELECT vintilha_jobs.email_set_paused($1) AS c", [
          target,
        ])
      ).rows[0].c;
    expect(await set(true)).toBe(true);
    try {
      expect(await set(true)).toBe(false);
      expect((await readEmailPanel(pool)).paused).toBe(true);
      await expect(deliver(owner, message.id)).resolves.toBe("skipped");
      expect(await new PostgresEmailOperations(operational).due()).toEqual([]);
      expect((await row(message.id)).attempts).toBe(0);
    } finally {
      expect(await set(false)).toBe(true);
    }
    await expect(deliver(owner, message.id)).resolves.toBe("accepted");
  });

  it("ignores the result of an attempt that lost its lease", async () => {
    const { owner } = await workerPerson();
    const message = await request(owner);
    const { database, keysFor, access } = scoped(owner);
    const outbox = new PostgresEmailOutbox(database, keysFor);
    const context = await access.authorize(undefined, "email:write");
    const old = (await outbox.claim(context, message.id))!;
    expect(old.ambiguous).toBe(false);
    expect(JSON.parse(old.content).to.address).toBe(address);
    await admin.query(
      "UPDATE vintilha_jobs.email_messages SET lease_until=now()-interval '1 second' WHERE id=$1",
      [message.id],
    );
    const recovered = (await outbox.claim(context, message.id))!;
    // The first attempt may have reached the provider before the process died.
    expect(recovered.ambiguous).toBe(true);
    expect(recovered.attempts).toBe(2);
    await outbox.accept(context, old, "<stale@relay.invalid>");
    await outbox.fail(context, old, {
      code: "invalid-request",
      retryable: false,
    });
    expect(await row(message.id)).toMatchObject({
      state: "sending",
      provider_message_id: null,
    });
    await outbox.accept(context, recovered, "<ok@relay.invalid>");
    expect(await row(message.id)).toMatchObject({
      state: "accepted",
      provider_message_id: "<ok@relay.invalid>",
    });
  });

  it("closes altered content as unreadable, without sending it", async () => {
    const { owner } = await workerPerson();
    const message = await request(owner);
    const other = await request(owner);
    const envelope = await content(other.id);
    await admin.query(
      "UPDATE vintilha.email_contents SET envelope=$1 WHERE message_id=$2",
      [envelope, message.id],
    );
    received.length = 0;
    await expect(deliver(owner, message.id)).resolves.toBe("failed");
    expect(received).toEqual([]);
    expect(await row(message.id)).toMatchObject({
      state: "failed",
      last_error: "content-unreadable",
    });
  });

  it("removes messages and content with the space", async () => {
    const { owner } = await workerPerson();
    const message = await request(owner);
    // As the account erasure does: cascades reach sibling tables in no guaranteed order.
    await admin.query("BEGIN");
    await admin.query("SET CONSTRAINTS ALL DEFERRED");
    await admin.query("DELETE FROM vintilha.tenants WHERE id=$1", [
      owner.tenantId,
    ]);
    await admin.query("COMMIT");
    expect(await row(message.id)).toBeUndefined();
    expect(await content(message.id)).toBeUndefined();
  });

  it("delivers through the real worker and queue, with no message lost across a restart", async () => {
    const { owner } = await workerPerson();
    answer = { status: 201, body: { messageId: "<ok@relay.invalid>" } };
    received.length = 0;
    // Accepted by the outbox while no worker runs.
    const beforeStart = await request(owner);
    let worker = await startWorker(workerEnv());
    try {
      await expect
        .poll(async () => (await row(beforeStart.id)).state, {
          timeout: 12000,
          interval: 100,
        })
        .toBe("accepted");
      await worker.stop();
      const whileStopped = await request(owner);
      // Died holding a lease: the replacement process must recover this one as well.
      const interrupted = await request(owner);
      await admin.query(
        "UPDATE vintilha_jobs.email_messages SET state='sending', attempts=1, lease_until=now()-interval '1 second' WHERE id=$1",
        [interrupted.id],
      );
      worker = await startWorker(workerEnv());
      await expect
        .poll(
          async () =>
            [
              (await row(whileStopped.id)).state,
              (await row(interrupted.id)).state,
            ].join(),
          { timeout: 12000, interval: 100 },
        )
        .toBe("accepted,accepted");
      expect(await row(interrupted.id)).toMatchObject({
        attempts: 2,
        ambiguous: true,
      });
      // Other tests leave messages pending, and this worker rightly delivers them as well.
      const delivered = received.map(
        ({ body }) => JSON.parse(body).headers.IdempotencyKey as string,
      );
      for (const id of [beforeStart.id, whileStopped.id, interrupted.id])
        expect(delivered.filter((value) => value === id)).toHaveLength(1);
    } finally {
      await worker.stop();
    }
    const jobs = await admin.query(
      "SELECT data,output FROM vintilha_queue.job WHERE name='email.send' AND data->>'tenantId'=$1",
      [owner.tenantId],
    );
    expect(jobs.rows.length).toBeGreaterThan(0);
    for (const job of jobs.rows) {
      expect(Object.keys(job.data).sort()).toEqual([
        "actorId",
        "messageId",
        "tenantId",
        "v",
      ]);
      expect(JSON.stringify(job)).not.toContain(address);
    }
    const panel = await readEmailPanel(pool);
    expect(panel.provider).toMatchObject({
      state: "operational",
      name: "Brevo",
      senderAddress: "remetente@synthetic.invalid",
      senderVerified: true,
      domainVerified: false,
    });
    expect(panel.provider.configuration).toContainEqual({
      name: "BREVO_API_KEY",
      present: true,
    });
    expect(panel.lastAcceptedAt).not.toBeNull();
    expect(JSON.stringify(panel)).not.toContain(apiKey);
    expect(JSON.stringify(panel)).not.toContain(address);
    expect(panel.recent[0]).toEqual({
      id: expect.any(String),
      kind: "diagnostic",
      state: "accepted",
      attempts: expect.any(Number),
      error: null,
      requestedAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  }, 40000);

  it("publishes not configured, and sends nothing, without a provider", async () => {
    const { owner } = await workerPerson();
    received.length = 0;
    const message = await request(owner);
    const worker = await startWorker({
      ...workerEnv(),
      EMAIL_PROVIDER: "",
      BREVO_API_KEY: "",
    });
    try {
      await expect
        .poll(async () => (await readEmailPanel(pool)).provider.state, {
          timeout: 12000,
          interval: 100,
        })
        .toBe("notConfigured");
      expect((await row(message.id)).state).toBe("queued");
      expect(received).toEqual([]);
    } finally {
      await worker.stop();
    }
    // Leaves nothing queued for the next test's worker.
    await admin.query(
      "DELETE FROM vintilha.email_contents WHERE message_id=$1",
      [message.id],
    );
    await admin.query("DELETE FROM vintilha_jobs.email_messages WHERE id=$1", [
      message.id,
    ]);
  }, 30000);

  it("says the worker is silent instead of repeating an old answer", async () => {
    await admin.query(
      "UPDATE vintilha_jobs.email_provider_state SET state='operational', checked_at=now()-interval '20 minutes'",
    );
    expect((await readEmailPanel(pool)).provider).toMatchObject({
      state: "unavailable",
      failure: "unreachable",
      senderAddress: null,
    });
  });

  it("has the outbox tables cascade from the space", async () => {
    const { rows } = await admin.query(`
      SELECT c.table_schema, c.table_name FROM information_schema.columns c
      WHERE c.column_name='tenant_id' AND c.table_name LIKE 'email_%'`);
    expect(rows).toHaveLength(2);
    const cascades = await admin.query(`
      SELECT conrelid::regclass::text AS name FROM pg_constraint
      WHERE contype='f' AND confrelid='vintilha.tenants'::regclass AND confdeltype='c'
        AND conrelid::regclass::text LIKE '%email_%'`);
    expect(cascades.rows).toHaveLength(2);
  });
});

describe("shared market-data cache", () => {
  const source = "brapi";
  const quote = (price: string) => ({
    symbol: "SINT3",
    name: "Empresa Sintética S.A.",
    currency: "BRL",
    price,
    previousClose: "40.5",
    changePercent: "-1.2345",
    marketTime: "2026-11-04T19:58:00.000Z",
  });
  const day = (date: string, close: string) => ({
    date,
    close,
    adjustedClose: close,
  });
  const archive = () => new PostgresMarketArchive(pool);
  const provider = (price: string) => ({
    id: "market-data" as const,
    source,
    configured: true,
    status: async () => ({ available: true as const }),
    quote: vi.fn(async () => ({ ...quote(price), symbol: "PART3" })),
    dailyHistory: vi.fn(async () => []),
    events: vi.fn(async () => []),
  });

  it("keeps public market data apart from private finances, with no tenant", async () => {
    const { rows } = await admin.query(`
      SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema='vintilha_market'`);
    expect(new Set(rows.map((r) => r.table_name))).toEqual(
      new Set([
        "quotes",
        "daily_prices",
        "lookups",
        "ticker_catalog",
        "ticker_catalog_sync",
      ]),
    );
    expect(
      rows.filter((r) => /tenant|owner|actor|user/u.test(r.column_name)),
    ).toEqual([]);
    // The private schema keeps its invariant: every table there is tenant-scoped under RLS.
    const leaked = await admin.query(
      "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='vintilha' AND c.relname IN ('quotes','daily_prices','lookups')",
    );
    expect(leaked.rows).toEqual([]);
  });

  it("lets the web add and update entries but never delete or truncate them", async () => {
    await archive().saveQuote(
      source,
      "SINT3",
      quote("41.18"),
      "2026-11-04T20:30:00.000Z",
    );
    for (const statement of [
      "DELETE FROM vintilha_market.quotes",
      "TRUNCATE vintilha_market.daily_prices",
      "DELETE FROM vintilha_market.lookups",
      "DROP TABLE vintilha_market.quotes",
    ])
      await expect(pool.query(statement)).rejects.toThrow();
    // The worker can update the listing, but it cannot read or mutate quote caches.
    await expect(
      workerPool.query("SELECT * FROM vintilha_market.quotes"),
    ).rejects.toThrow();
    await expect(
      pool.query("UPDATE vintilha_market.ticker_catalog SET is_active=false"),
    ).rejects.toThrow();
    await expect(
      workerPool.query("DELETE FROM vintilha_market.ticker_catalog"),
    ).rejects.toThrow();
  });

  it("atomically refreshes the shared ticker snapshot and keeps removed rows inactive", async () => {
    const workerArchive = new PostgresMarketArchive(workerPool);
    const at = "2026-11-04T20:30:00.000Z";
    const source = "test-catalog";
    const first = [
      {
        symbol: "SINT3",
        name: "Empresa Sintética",
        category: "stock" as const,
      },
      { symbol: "FICT11", name: "Fundo Sintético", category: "fii" as const },
    ];
    const firstLease = await workerArchive.claimTickerCatalogSync(
      source,
      at,
      "2026-11-04T20:40:00.000Z",
    );
    expect(firstLease).toEqual(expect.any(String));
    await workerArchive.saveTickerCatalog(
      source,
      first,
      at,
      "2026-11-05T20:30:00.000Z",
      firstLease!,
    );
    await expect(
      workerArchive.claimTickerCatalogSync(
        source,
        at,
        "2026-11-04T20:40:00.000Z",
      ),
    ).resolves.toBeNull();
    await expect(
      archive().searchTickers(source, "SINT3", 8),
    ).resolves.toMatchObject({
      source,
      checkedAt: at,
      tickers: [first[0]],
    });

    const next = "2026-11-05T20:30:00.000Z";
    const nextLease = await workerArchive.claimTickerCatalogSync(
      source,
      next,
      "2026-11-05T20:40:00.000Z",
    );
    expect(nextLease).toEqual(expect.any(String));
    await workerArchive.saveTickerCatalog(
      source,
      [first[0]!],
      next,
      "2026-11-06T20:30:00.000Z",
      nextLease!,
    );
    await expect(
      archive().searchTickers(source, "FICT", 8),
    ).resolves.toMatchObject({
      source,
      checkedAt: next,
      tickers: [],
    });
    const { rows } = await workerPool.query(
      "SELECT symbol,is_active FROM vintilha_market.ticker_catalog WHERE source=$1 ORDER BY symbol",
      [source],
    );
    expect(rows).toEqual([
      { symbol: "FICT11", is_active: false },
      { symbol: "SINT3", is_active: true },
    ]);
  });

  it("rejects a snapshot from a worker whose lease expired and was taken over", async () => {
    const workerArchive = new PostgresMarketArchive(workerPool);
    const source = "lease-test";
    const oldLease = await workerArchive.claimTickerCatalogSync(
      source,
      "2026-11-04T20:30:00.000Z",
      "2026-11-04T20:40:00.000Z",
    );
    const currentLease = await workerArchive.claimTickerCatalogSync(
      source,
      "2026-11-04T20:41:00.000Z",
      "2026-11-04T20:51:00.000Z",
    );
    expect(oldLease).toEqual(expect.any(String));
    expect(currentLease).toEqual(expect.any(String));
    expect(currentLease).not.toBe(oldLease);
    await expect(
      workerArchive.saveTickerCatalog(
        source,
        [{ symbol: "OLD3", name: "Snapshot vencido", category: "stock" }],
        "2026-11-04T20:40:30.000Z",
        "2026-11-05T20:40:30.000Z",
        oldLease!,
      ),
    ).rejects.toThrow("Ticker catalog lease expired");
    await workerArchive.saveTickerCatalog(
      source,
      [{ symbol: "NEW3", name: "Snapshot atual", category: "stock" }],
      "2026-11-04T20:41:30.000Z",
      "2026-11-05T20:41:30.000Z",
      currentLease!,
    );
    await expect(
      archive().searchTickers(source, "NEW", 8),
    ).resolves.toMatchObject({
      source,
      tickers: [{ symbol: "NEW3", name: "Snapshot atual", category: "stock" }],
    });
    const { rows } = await workerPool.query(
      "SELECT symbol FROM vintilha_market.ticker_catalog WHERE source=$1",
      [source],
    );
    expect(rows).toEqual([{ symbol: "NEW3" }]);
  });

  it("round-trips exact decimals and remembers a later not-found without erasing the quote", async () => {
    const store = archive();
    await store.saveQuote(
      source,
      "SINT3",
      quote("41.180000"),
      "2026-11-04T20:30:00.000Z",
    );
    expect(await store.quote(source, "SINT3")).toEqual({
      quote: quote("41.18"),
      fetchedAt: "2026-11-04T20:30:00.000Z",
      lookup: { outcome: "found", checkedAt: "2026-11-04T20:30:00.000Z" },
    });
    await store.saveQuote(source, "SINT3", null, "2026-11-04T21:30:00.000Z");
    expect(await store.quote(source, "SINT3")).toMatchObject({
      quote: { price: "41.18" },
      lookup: { outcome: "not-found", checkedAt: "2026-11-04T21:30:00.000Z" },
    });
    // A late, older answer never replaces a newer one.
    await store.saveQuote(
      source,
      "SINT3",
      quote("1"),
      "2026-11-04T19:00:00.000Z",
    );
    expect(await store.quote(source, "SINT3")).toMatchObject({
      quote: { price: "41.18" },
      lookup: { outcome: "not-found" },
    });
  });

  it("refuses rows outside the shape of public market data", async () => {
    const store = archive();
    for (const bad of [
      quote("0"),
      quote("-1"),
      quote("1.1234567"),
      { ...quote("1"), currency: "real" },
    ])
      await expect(
        store.saveQuote(source, "SINT3", bad, "2026-11-04T22:00:00.000Z"),
      ).rejects.toThrow();
    await expect(
      store.saveQuote(source, "sint3", quote("1"), "2026-11-04T22:00:00.000Z"),
    ).rejects.toThrow();
  });

  it("accumulates daily sessions, keeps them on empty answers and starts a new series on revision", async () => {
    const store = archive();
    await store.saveHistory(
      source,
      "HIST3",
      [day("2026-11-03", "40.5"), day("2026-11-04", "41.18")],
      "2026-11-04T20:30:00.000Z",
      null,
    );
    await store.saveHistory(
      source,
      "HIST3",
      [day("2026-11-04", "41.18"), day("2026-11-05", "41.9")],
      "2026-11-05T20:30:00.000Z",
      null,
    );
    expect(
      (await store.history(source, "HIST3")).prices.map((p) => p.date),
    ).toEqual(["2026-11-03", "2026-11-04", "2026-11-05"]);
    await store.saveHistory(
      source,
      "HIST3",
      [],
      "2026-11-06T20:30:00.000Z",
      null,
    );
    await store.saveHistory(
      source,
      "HIST3",
      null,
      "2026-11-07T20:30:00.000Z",
      null,
    );
    const kept = await store.history(source, "HIST3");
    expect(kept.prices).toHaveLength(3);
    expect(kept.lookup).toEqual({
      outcome: "not-found",
      checkedAt: "2026-11-07T20:30:00.000Z",
    });
    await store.saveHistory(
      source,
      "HIST3",
      [day("2026-11-04", "20.59"), day("2026-11-05", "20.95")],
      "2026-11-08T20:30:00.000Z",
      "2026-11-04",
    );
    expect((await store.history(source, "HIST3")).prices).toEqual([
      day("2026-11-04", "20.59"),
      day("2026-11-05", "20.95"),
    ]);
    // The older session stays stored, outside the current series.
    const { rows } = await admin.query(
      "SELECT count(*)::int AS n FROM vintilha_market.daily_prices WHERE symbol='HIST3'",
    );
    expect(rows[0].n).toBe(3);
  });

  it("serves one provider call to a second process sharing only the database", async () => {
    const source = provider("12.34");
    await new MarketData(source, archive(), noMarketCache).quote("PART3");
    await expect(
      new MarketData(source, archive(), noMarketCache).quote("PART3"),
    ).resolves.toMatchObject({ status: "found", quote: { price: "12.34" } });
    expect(source.quote).toHaveBeenCalledTimes(1);
  });
});

describe("open sign-up on real PostgreSQL", () => {
  // The web's own role, with no provisioning rights.
  let store: EncryptedIdentityStore;
  beforeAll(() => {
    store = new EncryptedIdentityStore(
      identityPool,
      new RecordEnvelope(keys),
      randomBytes(32),
      randomUUID(),
    );
  });
  const origin = "http://127.0.0.1:3196";
  const person = () => ({
    name: "Pessoa Sintética",
    email: `cadastro-${randomUUID()}@synthetic.invalid`,
    password: "uma frase sintética",
  });
  it("creates an isolated participant who signs in at once, with an empty space", async () => {
    const auth = createIdentityAuth(store, {
      origin,
      secret: randomBytes(32).toString("hex"),
    });
    const access = new BetterAuthAccess(auth, store);
    const input = person();
    await new Registration(new PostgresAdministration(store), true).create(
      input,
    );
    const response = await auth.handler(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ email: input.email, password: input.password }),
      }),
    );
    expect(response.status).toBe(200);
    const cookie = response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    const account = await access.identity(cookie);
    expect(account).toMatchObject({
      role: "participant",
      mustChangePassword: false,
      blocked: false,
    });
    await expect(access.administrator(cookie)).rejects.toMatchObject({
      code: "forbidden",
    });
    const { rows } = await admin.query(
      "SELECT count(*)::int AS spaces FROM vintilha.tenants WHERE owner_user_id=$1",
      [account.userId],
    );
    expect(rows).toEqual([{ spaces: 1 }]);
  });
  it("creates one account when the same e-mail arrives several times together", async () => {
    const registration = new Registration(
      new PostgresAdministration(store),
      true,
    );
    const input = person();
    const outcomes = await Promise.allSettled(
      [input.email, input.email.toUpperCase(), input.email].map((email) =>
        registration.create({ ...input, email }),
      ),
    );
    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(1);
    for (const outcome of outcomes)
      if (outcome.status === "rejected")
        expect(outcome.reason).toMatchObject({ code: "conflict" });
  });
});

describe("Redis first layer", () => {
  const url = process.env.VINTILHA_TEST_REDIS_URL;
  if (!url)
    throw new Error(
      "Use npm run test:integration, which starts a disposable Redis",
    );
  const cache = new RedisMarketCache(url);
  afterAll(() => cache.close());

  it("expires entries with the given lifetime", async () => {
    await cache.set("market:test:ttl", '{"status":"found"}', 1);
    expect(await cache.get("market:test:ttl")).toBe('{"status":"found"}');
    await new Promise((done) => setTimeout(done, 1200));
    expect(await cache.get("market:test:ttl")).toBeNull();
  });

  it("gives the lock to one holder and only that holder releases it", async () => {
    const token = await cache.lock("market:test:lock", 5000);
    expect(token).toEqual(expect.any(String));
    expect(await cache.lock("market:test:lock", 5000)).toBeNull();
    await cache.unlock("market:test:lock", "someone-else");
    expect(await cache.lock("market:test:lock", 5000)).toBeNull();
    await cache.unlock("market:test:lock", token!);
    expect(await cache.lock("market:test:lock", 5000)).toEqual(
      expect.any(String),
    );
  });

  it("counts a request limit across processes until the window ends", async () => {
    const one = new RedisLimitStore(url);
    const other = new RedisLimitStore(url);
    const key = `limit:test:${randomUUID()}`;
    expect(await one.hit(key, 1)).toEqual({ count: 1, resetSeconds: 1 });
    expect((await other.hit(key, 1)).count).toBe(2);
    await other.clear(key);
    expect((await one.hit(key, 1)).count).toBe(1);
    await new Promise((done) => setTimeout(done, 1200));
    expect((await one.hit(key, 1)).count).toBe(1);
    await Promise.all([one.close(), other.close()]);
  });

  it("keeps counting in this process when Redis is unreachable", async () => {
    const down = new RedisLimitStore("redis://127.0.0.1:9/0", undefined, 300);
    expect((await down.hit("limit:test:down", 60)).count).toBe(1);
    expect((await down.hit("limit:test:down", 60)).count).toBe(2);
    await down.close();
  });

  it("shares cached answers between two processes", async () => {
    const other = new RedisMarketCache(url);
    const source = {
      id: "market-data" as const,
      source: "brapi",
      configured: true,
      status: async () => ({ available: true as const }),
      quote: vi.fn(async () => ({
        symbol: "REDS3",
        name: null,
        currency: "BRL",
        price: "7.5",
        previousClose: null,
        changePercent: null,
        marketTime: "2026-11-04T19:58:00.000Z",
      })),
      dailyHistory: vi.fn(async () => []),
      searchTickers: vi.fn(async () => []),
      events: vi.fn(async () => []),
    };
    const archive = new PostgresMarketArchive(pool);
    await new MarketData(source, archive, cache).quote("REDS3");
    await expect(
      new MarketData(source, archive, other).quote("REDS3"),
    ).resolves.toMatchObject({ quote: { price: "7.5" } });
    expect(source.quote).toHaveBeenCalledTimes(1);
    expect(await other.get("market:v1:brapi:quote:REDS3")).toContain('"7.5"');
    await other.close();
  });

  it("fails fast when Redis is unreachable, so the archive answers instead", async () => {
    const down = new RedisMarketCache("redis://127.0.0.1:9/0", 300);
    const started = Date.now();
    await expect(down.get("market:test:any")).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(2000);
    const source = {
      id: "market-data" as const,
      source: "brapi",
      configured: true,
      status: async () => ({ available: true as const }),
      quote: vi.fn(async () => ({
        symbol: "DOWN3",
        name: null,
        currency: "BRL",
        price: "5",
        previousClose: null,
        changePercent: null,
        marketTime: "2026-11-04T19:58:00.000Z",
      })),
      dailyHistory: vi.fn(async () => []),
      searchTickers: vi.fn(async () => []),
      events: vi.fn(async () => []),
    };
    const market = new MarketData(
      source,
      new PostgresMarketArchive(pool),
      down,
    );
    await market.quote("DOWN3");
    await expect(market.quote("DOWN3")).resolves.toMatchObject({
      status: "found",
    });
    expect(source.quote).toHaveBeenCalledTimes(1);
    await down.close();
  });
});

describe("Open Finance PostgreSQL integration", () => {
  it("encrypts preview values, confirms through application services, isolates tenants and retains minimal revocation retry after erasure", async () => {
    const { startFakePolp, fakePolpTransport, syntheticFinanceInstitution } =
      await import("../e2e/support/fake-polp");
    const { composeOpenFinance } = await import("@/bootstrap/open-finance");
    const fake = await startFakePolp();
    const flowPool = new Pool({ ...pool.options, max: 5 });
    const localAccess = new SyntheticWorkspace();
    const ownerSession = localAccess.start().token,
      otherSession = localAccess.start().token;
    const owner = await localAccess.authorize(ownerSession, "accounts:read"),
      other = await localAccess.authorize(otherSession, "accounts:read");
    for (const context of [owner, other])
      await admin.query(
        "INSERT INTO vintilha.tenants(id,owner_user_id) VALUES($1,$2)",
        [context.tenantId, context.actorId],
      );
    const financialKeys = new TenantKeys(keys);
    const database = new TenantDatabase(flowPool, localAccess);
    const services = financialServices(localAccess, database, financialKeys);
    const finance = composeOpenFinance(
      localAccess,
      database,
      financialKeys,
      services,
      {
        OPEN_FINANCE_PROVIDER: "polp",
        POLP_MODE: "sandbox",
        POLP_SANDBOX_CLIENT_ID: "synthetic-polp-client",
        POLP_SANDBOX_CLIENT_SECRET: "synthetic-polp-secret",
      },
      fakePolpTransport(fake.origin),
    ).service;
    try {
      const { id } = await finance.create(ownerSession, {
        institutionId: syntheticFinanceInstitution,
        products: ["accounts", "cards", "investments"],
        cpf: "12345678900",
        acceptedTerms: true,
      });
      const preview = (await finance.preview(ownerSession, id)) as {
        revision: string;
        resources: { externalId: string; kind: string }[];
      };
      expect(await services.accounts.list(ownerSession)).toHaveLength(0);
      const { rows } = await admin.query(
        "SELECT data,secret FROM vintilha.open_finance_connections WHERE tenant_id=$1",
        [owner.tenantId],
      );
      const metadata = JSON.stringify(rows[0].data);
      expect(metadata).not.toContain("1234.56");
      expect(metadata).not.toContain("42.10");
      expect(metadata).not.toContain("12345678900");
      expect(rows[0].secret).not.toContain("42.10");
      expect(
        (
          await flowPool.query(
            "SELECT * FROM vintilha.open_finance_connections",
          )
        ).rows,
      ).toHaveLength(0);
      await expect(finance.preview(otherSession, id)).rejects.toMatchObject({
        code: "notFound",
      });
      const result = await finance.confirm(ownerSession, id, {
        revision: preview.revision,
        selections: preview.resources.map((r) => ({
          externalId: r.externalId,
          localId: null,
          create: true,
          ...(r.kind === "card" ? { closingDay: 10, dueDay: 17 } : {}),
        })),
      });
      expect(result).toMatchObject({ created: 7, failed: 0 });
      expect(await finance.sync(ownerSession, id)).toMatchObject({
        duplicates: 4,
        created: 0,
      });
      const entry = (await services.ledger.query(ownerSession, {})).entries[0]!;
      expect(entry.amount).toBe("42.10");
      const read = await localAccess.authorize(otherSession, "accounts:read");
      expect(
        await database.run(
          read,
          "accounts:read",
          async (tx) =>
            (
              await tx.execute(
                sql`SELECT * FROM vintilha.open_finance_connections`,
              )
            ).rows,
        ),
      ).toHaveLength(0);
      const wrong = await localAccess.authorize(otherSession, "accounts:write");
      await expect(
        database.run(wrong, "accounts:write", (tx) =>
          tx.execute(
            sql`INSERT INTO vintilha.open_finance_connections(tenant_id,id,version,data,secret) VALUES(${owner.tenantId}::uuid,${randomUUID()}::uuid,1,'{}','synthetic')`,
          ),
        ),
      ).rejects.toThrow("Persistence unavailable");
      expect(
        (await services.ledger.query(otherSession, {})).entries,
      ).toHaveLength(0);
      const { PostgresOpenFinance } =
        await import("@/adapters/postgres/open-finance");
      const isolated = new PostgresOpenFinance(database, financialKeys);
      const mixed = vi.fn(async () => undefined);
      await expect(
        isolated.exclusive(
          await localAccess.authorize(ownerSession, "accounts:write"),
          await localAccess.authorize(otherSession, "accounts:read"),
          mixed,
        ),
      ).rejects.toMatchObject({ code: "forbidden" });
      expect(mixed).not.toHaveBeenCalled();
      await admin.query("DELETE FROM vintilha.tenants WHERE id=$1", [
        owner.tenantId,
      ]);
      expect(
        (
          await admin.query(
            "SELECT * FROM vintilha.open_finance_connections WHERE tenant_id=$1",
            [owner.tenantId],
          )
        ).rows,
      ).toHaveLength(0);
      const pending = await admin.query(
        "SELECT * FROM vintilha_jobs.finance_revocations WHERE id=$1",
        [id],
      );
      expect(pending.rows).toHaveLength(1);
      expect(Object.keys(pending.rows[0]).sort()).toEqual(
        [
          "id",
          "external_id",
          "mode",
          "attempts",
          "next_attempt_at",
          "confirmed_at",
        ].sort(),
      );
      const workerDirectory = await mkdtemp(
        join(tmpdir(), "vintilha-finance-worker-"),
      );
      const keyFile = join(workerDirectory, "key");
      await writeFile(keyFile, randomBytes(32), { mode: 0o600 });
      const worker = await startWorker(
        {
          NODE_ENV: "test",
          VINTILHA_APP_ENABLED: "true",
          DATABASE_WORKER_URL: workerUrl,
          ENCRYPTION_KEY_PROVIDER: "local",
          LOCAL_KEK_PATH: keyFile,
          OPEN_FINANCE_PROVIDER: "polp",
          POLP_MODE: "sandbox",
          POLP_SANDBOX_CLIENT_ID: "synthetic-polp-client",
          POLP_SANDBOX_CLIENT_SECRET: "synthetic-polp-secret",
        },
        { financeTransport: fakePolpTransport(fake.origin) },
      );
      try {
        expect(
          (
            await admin.query(
              "SELECT confirmed_at FROM vintilha_jobs.finance_revocations WHERE id=$1",
              [id],
            )
          ).rows[0].confirmed_at,
        ).not.toBeNull();
      } finally {
        await worker.stop();
        await rm(workerDirectory, { recursive: true, force: true });
      }
      expect(
        fake.calls.some((call) =>
          call.startsWith("DELETE /api/v2/sandbox/consents/"),
        ),
      ).toBe(true);
      expect(
        fake.calls.every((call) => !call.includes("/api/v2/consents/")),
      ).toBe(true);
    } finally {
      financialKeys.clear();
      await flowPool.end();
      await fake.close();
    }
  }, 30000);
  it("queues a revocation at erasure only for consents this service created, not for a linked bank", async () => {
    const seed = async (provider?: string) => {
      const tenantId = randomUUID(),
        id = randomUUID();
      await admin.query(
        "INSERT INTO vintilha.tenants(id,owner_user_id) VALUES($1,$2)",
        [tenantId, randomUUID()],
      );
      await admin.query(
        "INSERT INTO vintilha.open_finance_connections(tenant_id,id,version,data,secret) VALUES($1,$2,1,$3,'synthetic')",
        [
          tenantId,
          id,
          {
            externalId: randomUUID(),
            mode: "production",
            status: "authorised",
            ...(provider ? { provider } : {}),
          },
        ],
      );
      await admin.query("DELETE FROM vintilha.tenants WHERE id=$1", [tenantId]);
      const { rowCount } = await admin.query(
        "DELETE FROM vintilha_jobs.finance_revocations WHERE id=$1",
        [id],
      );
      return rowCount;
    };
    expect(await seed("pluggy")).toBe(0);
    expect(await seed("polp")).toBe(1);
    expect(await seed()).toBe(1);
  });
  it("recognizes the person behind a configured e-mail and nobody else", async () => {
    const person = await workerPerson(),
      other = await workerPerson();
    const { email } = person;
    expect(await person.store.isUser(person.owner.actorId, email)).toBe(true);
    expect(
      await person.store.isUser(person.owner.actorId, email.toUpperCase()),
    ).toBe(true);
    expect(await person.store.isUser(other.owner.actorId, email)).toBe(false);
    expect(
      await person.store.isUser(
        person.owner.actorId,
        "ninguem@example.invalid",
      ),
    ).toBe(false);
  });
  it("stores a second bank whose movements join transfers of the first one", async () => {
    const { cookie, services } = await workerPerson();
    const bank = async (name: string, direction: "in" | "out") => {
      const account = await services.accounts.create(
        cookie,
        { ...details, nickname: name },
        randomUUID(),
      );
      const line = (id: string, amount: string) => ({
        requestId: randomUUID(),
        externalId: `${name}:${id}`,
        connectionId: name,
        resourceId: "accounts:synthetic",
        institutionId: name,
        consultedAt: "2026-11-07T12:00:00.000Z",
        details: {
          kind: "adjustment" as const,
          direction,
          amount,
          currency: "BRL" as const,
          accountId: account.id,
          destinationAccountId: null,
          date: "2026-11-05",
          destinationDate: null,
          description: "Transferência sintética",
          payee: "",
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted" as const,
        },
      });
      return { account, line };
    };
    const first = await bank("first", "out");
    const second = await bank("second", "in");
    await services.ledger.importConnected(cookie, [first.line("a", "50.00")]);
    const lines = [second.line("a", "50.00"), second.line("b", "7.00")];
    expect(await services.ledger.importConnected(cookie, lines)).toEqual([
      "created",
      "created",
    ]);
    const { entries } = await services.ledger.query(cookie, {});
    expect(entries).toHaveLength(2);
    const transfer = entries.find((entry) => entry.kind === "transfer")!;
    expect(transfer).toMatchObject({
      accountId: first.account.id,
      destinationAccountId: second.account.id,
    });
    expect(await services.ledger.importConnected(cookie, lines)).toEqual([
      "duplicates",
      "duplicates",
    ]);
    // Removing the transfer removes both ends: the bank sending one again does not bring it back.
    await services.ledger.remove(cookie, transfer.id, {
      version: transfer.version,
    });
    expect(await services.ledger.importConnected(cookie, lines)).toEqual([
      "review",
      "duplicates",
    ]);
  });
  it("synchronizes a confirmed consent autonomously with a task-bound tenant and keeps manual corrections", async () => {
    const { startFakePolp, fakePolpTransport, syntheticFinanceInstitution } =
      await import("../e2e/support/fake-polp");
    const { composeOpenFinance } = await import("@/bootstrap/open-finance");
    const fake = await startFakePolp(),
      person = await workerPerson();
    const flowPool = new Pool({ ...pool.options, max: 5 });
    const financialKeys = new TenantKeys(keys);
    const database = new TenantDatabase(flowPool, person.access);
    const services = financialServices(person.access, database, financialKeys);
    const finance = composeOpenFinance(
      person.access,
      database,
      financialKeys,
      services,
      {
        OPEN_FINANCE_PROVIDER: "polp",
        POLP_MODE: "sandbox",
        POLP_SANDBOX_CLIENT_ID: "synthetic-polp-client",
        POLP_SANDBOX_CLIENT_SECRET: "synthetic-polp-secret",
      },
      fakePolpTransport(fake.origin),
    ).service;
    let worker: Awaited<ReturnType<typeof startWorker>> | undefined;
    try {
      const { id } = await finance.create(person.cookie, {
        institutionId: syntheticFinanceInstitution,
        products: ["accounts"],
        cpf: "12345678900",
        acceptedTerms: true,
      });
      const preview = await finance.preview(person.cookie, id);
      await finance.confirm(person.cookie, id, {
        revision: preview.revision,
        selections: [
          {
            externalId: preview.resources[0]!.externalId,
            localId: null,
            create: true,
          },
        ],
      });
      const entry = (await services.ledger.query(person.cookie, {}))
        .entries[0]!;
      await services.ledger.update(person.cookie, entry.id, {
        version: entry.version,
        details: {
          kind: entry.kind,
          amount: "43.00",
          currency: entry.currency,
          accountId: entry.accountId,
          destinationAccountId: null,
          date: entry.date,
          destinationDate: null,
          description: "Minha correção sintética",
          payee: "",
          notes: "Preservar nota",
          categoryId: null,
          tagIds: [],
          status: "posted",
        },
      });
      const source = (
        await admin.query(
          "SELECT data->>'externalId' AS external_id FROM vintilha.open_finance_connections WHERE tenant_id=$1 AND id=$2",
          [person.owner.tenantId, id],
        )
      ).rows[0].external_id;
      fake.advance(source);
      await database.run(
        await person.access.authorize(person.cookie, "accounts:write"),
        "accounts:write",
        (tx) =>
          tx.execute(
            sql`UPDATE vintilha.open_finance_connections SET data=jsonb_set(data,'{nextSyncAt}','"2000-01-01T00:00:00Z"') WHERE tenant_id=${person.owner.tenantId}::uuid AND id=${id}::uuid`,
          ),
      );
      worker = await startWorker(
        {
          NODE_ENV: "test",
          VINTILHA_APP_ENABLED: "true",
          DATABASE_WORKER_URL: workerUrl,
          ENCRYPTION_KEY_PROVIDER: "local",
          LOCAL_KEK_PATH: join(directory, "key"),
          OPEN_FINANCE_PROVIDER: "polp",
          POLP_MODE: "sandbox",
          POLP_SANDBOX_CLIENT_ID: "synthetic-polp-client",
          POLP_SANDBOX_CLIENT_SECRET: "synthetic-polp-secret",
        },
        { financeTransport: fakePolpTransport(fake.origin) },
      );
      // The queue is shared with the whole file: this job waits behind the ones earlier tests left
      // for their own tenants, so the deadline bounds a stuck worker, not how fast it gets here.
      await vi.waitFor(
        async () => {
          const { rows } = await admin.query(
            "SELECT data->'lastResult' AS result FROM vintilha.open_finance_connections WHERE tenant_id=$1 AND id=$2",
            [person.owner.tenantId, id],
          );
          expect(rows[0].result).toMatchObject({
            created: 1,
            duplicates: 1,
            failed: 0,
          });
        },
        { timeout: 60_000, interval: 100 },
      );
      const entries = (await services.ledger.query(person.cookie, {})).entries;
      expect(entries).toHaveLength(2);
      expect(entries.find((e) => e.id === entry.id)).toMatchObject({
        amount: "43.00",
        description: "Minha correção sintética",
        notes: "Preservar nota",
      });
    } finally {
      await worker?.stop();
      financialKeys.clear();
      await flowPool.end();
      await fake.close();
    }
  }, 90_000);
});
