import "server-only";
import { readDevelopmentKeyFile } from "@/adapters/crypto/local-key-provider";
import { Pool } from "pg";
import {
  databaseConfiguration,
  keyProviderConfiguration,
} from "./runtime-config";
import { encryptionApplication } from "./encryption";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";
import { createIdentityAuth } from "@/adapters/identity/better-auth";
import { BetterAuthAccess } from "@/adapters/identity/access";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import { PostgresAccounts } from "@/adapters/postgres/accounts";
import { PostgresLedger } from "@/adapters/postgres/ledger";
import { PostgresBalances } from "@/adapters/postgres/balances";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Balances } from "@/modules/balances/application/balances";
import { PostgresCards } from "@/adapters/postgres/cards";
import { Cards } from "@/modules/cards/application/cards";
import { PostgresPlanning } from "@/adapters/postgres/planning";
import { Planning } from "@/modules/planning/application/planning";
import { PostgresInvestments } from "@/adapters/postgres/investments";
import { Investments } from "@/modules/investments/application/investments";
import { randomUUID } from "node:crypto";
import { todayInBrazil } from "@/lib/brazil-date";
import { z } from "zod";
import { Administration } from "@/modules/administration/application/administration";
import { PostgresAdministration } from "@/adapters/identity/administration";
import {
  opaqueTokens,
  PostgresTokens,
  TokenVerifier,
} from "@/adapters/identity/api-tokens";
import { ApiTokens } from "@/modules/api-tokens/application/tokens";
import { unavailableConnectors } from "@/adapters/connectors/unavailable";
import { ExternalServices } from "@/modules/connectors/application";
import { Reconciliations } from "@/modules/reconciliation/application/reconciliations";
import { Imports } from "@/modules/imports/application/imports";
import { Review } from "@/modules/review/application/review";
import { Sharing } from "@/modules/sharing/application/sharing";
import { Notifications } from "@/modules/notifications/application/notifications";
import { Reports } from "@/modules/reports/application/reports";
import { Overview } from "@/modules/overview/application/overview";
import { Attachments } from "@/modules/attachments/application/attachments";
import {
  S3ObjectStorage,
  TenantObjectCipher,
} from "@/adapters/storage/object-storage";
import {
  PostgresNotifications,
  PostgresReports,
  PostgresSharing,
} from "@/adapters/postgres/extended";
import { SimplePdfRenderer } from "@/adapters/pdf/simple-pdf";
import { FullExport } from "@/modules/portability/full-export";
import {
  ConnectorProbe,
  DatabaseProbe,
  jobQueueProbe,
  KeyProviderProbe,
  ObjectStorageProbe,
} from "@/adapters/platform/probes";
import packageManifest from "../../package.json";

async function composeApplication() {
  // An executable development path with persistence, not a financial production release.
  if (
    process.env.VINTILHA_APP_ENABLED !== "true" ||
    process.env.NODE_ENV === "production"
  )
    throw new Error("Private application unavailable");
  const { connectionString } = databaseConfiguration("web", process.env);
  const config = z
    .object({
      APP_URL: z.url(),
      AUTH_SECRET: z.string().min(32),
      AUTH_INDEX_KEY_PATH: z.string().startsWith("/"),
      INSTALLATION_ID: z.string().uuid(),
    })
    .parse(process.env);
  const { encryption, tenantKeys } = await encryptionApplication();
  const { provider: keyProvider } = keyProviderConfiguration(process.env);
  // Separate pools prevent session revalidation from waiting for its own financial transaction.
  const financialPool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000,
  });
  const identityPool = new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 5000,
  });
  const key = await readDevelopmentKeyFile(config.AUTH_INDEX_KEY_PATH);
  const store = new EncryptedIdentityStore(
    identityPool,
    encryption,
    key,
    config.INSTALLATION_ID,
  );
  const auth = createIdentityAuth(store, {
    origin: config.APP_URL,
    secret: config.AUTH_SECRET,
  });
  const access = new BetterAuthAccess(
    auth,
    store,
    new TokenVerifier(identityPool),
  );
  const database = new TenantDatabase(financialPool, access);
  const accountRepository = new PostgresAccounts(database);
  const ledgerRepository = new PostgresLedger(database, tenantKeys);
  const now = () => new Date().toISOString();
  const ledger = new Ledger(access, ledgerRepository, accountRepository, {
    id: randomUUID,
    now,
  });
  const balanceRepository = new PostgresBalances(database, tenantKeys);
  const reconciliations = new Reconciliations(
    access,
    ledgerRepository,
    balanceRepository,
    accountRepository,
    { id: randomUUID, now },
  );
  const balances = new Balances(
    access,
    balanceRepository,
    ledgerRepository,
    accountRepository,
    now,
    reconciliations,
  );
  const cardRepo = new PostgresCards(database, tenantKeys);
  const cards = new Cards(
    access,
    cardRepo,
    ledgerRepository,
    ledger,
    accountRepository,
    { id: randomUUID, today: () => todayInBrazil() },
  );
  const cardsRepository = cardRepo;
  const investmentsRepository = new PostgresInvestments(database, tenantKeys);
  const investments = new Investments(
    access,
    investmentsRepository,
    accountRepository,
    ledgerRepository,
    balances,
    cards,
    { id: randomUUID, today: () => todayInBrazil(), now },
  );
  const planningRepository = new PostgresPlanning(database, tenantKeys);
  const planning = new Planning(
    access,
    planningRepository,
    ledgerRepository,
    accountRepository,
    cards,
    balances,
    { id: randomUUID, today: () => todayInBrazil() },
    ledger,
  );
  const accounts = new Accounts(access, accountRepository);
  const imports = new Imports(
    access,
    ledgerRepository,
    balanceRepository,
    accountRepository,
    cards,
    investments,
    { id: randomUUID, now },
  );
  const review = new Review(
    access,
    ledgerRepository,
    balances,
    imports,
    planning,
    { id: randomUUID, now },
  );
  const storage = process.env.OBJECT_STORAGE_ENDPOINT
    ? new S3ObjectStorage(
        z
          .object({
            OBJECT_STORAGE_ENDPOINT: z.url(),
            OBJECT_STORAGE_REGION: z.string().min(1),
            OBJECT_STORAGE_BUCKET: z.string().min(1),
            OBJECT_STORAGE_ACCESS_KEY_ID: z.string().min(1),
            OBJECT_STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
            OBJECT_STORAGE_FORCE_PATH_STYLE: z.string().optional(),
          })
          .transform((env) => ({
            endpoint: env.OBJECT_STORAGE_ENDPOINT,
            region: env.OBJECT_STORAGE_REGION,
            bucket: env.OBJECT_STORAGE_BUCKET,
            accessKeyId: env.OBJECT_STORAGE_ACCESS_KEY_ID,
            secretAccessKey: env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
            forcePathStyle: env.OBJECT_STORAGE_FORCE_PATH_STYLE === "true",
          }))
          .parse(process.env),
      )
    : null;
  const sharingRepository = new PostgresSharing(database, tenantKeys);
  const notificationsRepository = new PostgresNotifications(
    database,
    tenantKeys,
  );
  const reportsRepository = new PostgresReports(database, tenantKeys);
  return {
    auth,
    access,
    fullExport: new FullExport(
      access,
      {
        accounts: accountRepository,
        ledger: ledgerRepository,
        balances: balanceRepository,
        cards: cardsRepository,
        planning: planningRepository,
        investments: investmentsRepository,
        sharing: sharingRepository,
        reports: reportsRepository,
        notifications: notificationsRepository,
      },
      now,
    ),
    administration: new Administration(
      access,
      new PostgresAdministration(store),
      {
        probes: [
          new DatabaseProbe(identityPool, process.env),
          new ObjectStorageProbe(storage, process.env),
          new KeyProviderProbe(
            encryption,
            keyProvider,
            config.INSTALLATION_ID,
            process.env,
          ),
          jobQueueProbe,
          new ConnectorProbe(unavailableConnectors.openFinance, process.env),
          new ConnectorProbe(unavailableConnectors.marketData, process.env),
          new ConnectorProbe(unavailableConnectors.ai, process.env),
        ],
        facts: {
          version: packageManifest.version,
          environment: process.env.NODE_ENV ?? "development",
          runtime: `Node.js ${process.versions.node}`,
          startedAt: new Date(
            Date.now() - process.uptime() * 1000,
          ).toISOString(),
          keyProvider,
        },
        objects: storage,
      },
    ),
    accounts,
    ledger,
    cards,
    balances,
    investments,
    planning,
    reconciliations,
    imports,
    review,
    sharing: new Sharing(
      access,
      sharingRepository,
      ledgerRepository,
      ledger,
      randomUUID,
    ),
    notifications: new Notifications(
      access,
      notificationsRepository,
      ledgerRepository,
      planning,
      review,
      { id: randomUUID, now, today: () => todayInBrazil() },
    ),
    reports: new Reports(
      access,
      reportsRepository,
      { ledger, accounts, balances, cards, planning, investments },
      { id: randomUUID, now, today: () => todayInBrazil() },
    ),
    overview: new Overview(
      access,
      { ledger, balances, cards, planning, investments, review },
      () => todayInBrazil(),
    ),
    attachments: new Attachments(
      access,
      ledgerRepository,
      storage,
      new TenantObjectCipher(database, tenantKeys),
      { id: randomUUID, now },
    ),
    tokens: new ApiTokens(
      access,
      new PostgresTokens(database, tenantKeys),
      opaqueTokens,
      { id: randomUUID, now },
    ),
    external: new ExternalServices(
      access,
      accountRepository,
      unavailableConnectors,
    ),
    pdf: new SimplePdfRenderer(),
  };
}
const runtime = globalThis as typeof globalThis & {
  vintilhaPersistentApplicationV4?: ReturnType<typeof composeApplication>;
};
export function application() {
  return (runtime.vintilhaPersistentApplicationV4 ??=
    composeApplication().catch(() => {
      delete runtime.vintilhaPersistentApplicationV4;
      throw new Error("Private application unavailable");
    }));
}
