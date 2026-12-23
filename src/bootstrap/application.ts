import "server-only";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { readDevelopmentKeyFile } from "@/adapters/crypto/local-key-provider";
import {
  databaseConfiguration,
  keyProviderConfiguration,
} from "./runtime-config";
import { encryptionApplication } from "./encryption";
import { financialServices } from "./financial-services";
import { objectStorageApplication } from "./storage";
import { composeOpenFinance } from "./open-finance";
import { composeMarketData } from "./market-data";
import { composeLimits } from "./limits";
import { registrationOpen } from "./runtime-config";
import { Registration } from "@/modules/access/application/registration";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";
import { createIdentityAuth } from "@/adapters/identity/better-auth";
import { BetterAuthAccess } from "@/adapters/identity/access";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import { PostgresReportFiles } from "@/adapters/postgres/report-files";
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
import { InvestmentMarket } from "@/modules/investments/application/market";
import { Overview } from "@/modules/overview/application/overview";
import { Attachments } from "@/modules/attachments/application/attachments";
import { TenantObjectCipher } from "@/adapters/storage/object-storage";
import { ReportFiles } from "@/modules/reports/application/files";
import { FullExport } from "@/modules/portability/full-export";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  ConnectorProbe,
  DatabaseProbe,
  KeyProviderProbe,
  ObjectStorageProbe,
} from "@/adapters/platform/probes";
import { JobQueueProbe } from "@/adapters/jobs/probe";
import { EmailServiceProbe } from "@/adapters/email/panel";
import { privateRuntimeAllowed } from "./private-runtime";
import packageManifest from "../../package.json";

async function composeApplication() {
  if (
    process.env.VINTILHA_APP_ENABLED !== "true" ||
    !privateRuntimeAllowed(process.env)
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
  const { encryption, tenantKeys, fileKeys } = await encryptionApplication();
  const { provider: keyProvider } = keyProviderConfiguration(process.env);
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
  // Public market data has no tenant: its own small pool, outside the tenant transaction.
  const marketPool = new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 5000,
  });
  const { connector: marketData, market } = composeMarketData(marketPool);
  const { repositories, ...services } = financialServices(
    access,
    database,
    tenantKeys,
  );
  const finance = composeOpenFinance(access, database, tenantKeys, services);
  const connectors = {
    ...unavailableConnectors,
    marketData,
    openFinance: finance.connector,
  };
  const storage = objectStorageApplication();
  const now = () => new Date().toISOString();
  const accounts = new PostgresAdministration(store);
  return {
    ...services,
    openFinance: finance.service,
    auth,
    access,
    limits: composeLimits(config.AUTH_SECRET),
    fullExport: new FullExport(access, repositories, now),
    registration: new Registration(accounts, registrationOpen(process.env)),
    administration: new Administration(access, accounts, {
      probes: [
        new DatabaseProbe(identityPool, process.env),
        new ObjectStorageProbe(storage, process.env),
        new KeyProviderProbe(
          encryption,
          keyProvider,
          config.INSTALLATION_ID,
          process.env,
        ),
        new JobQueueProbe(identityPool),
        new ConnectorProbe(finance.connector, process.env),
        new ConnectorProbe(marketData, process.env),
        new ConnectorProbe(unavailableConnectors.ai, process.env),
        new EmailServiceProbe(identityPool),
      ],
      facts: {
        version: packageManifest.version,
        environment: process.env.NODE_ENV ?? "development",
        runtime: `Node.js ${process.versions.node}`,
        startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        keyProvider,
      },
      objects: storage,
    }),
    reportFiles: new ReportFiles(
      access,
      new PostgresReportFiles(database),
      services.reports,
      storage,
      new TenantObjectCipher(database, fileKeys, {
        purpose: "report-pdf-v1",
        read: "reports:read",
        write: "reports:write",
      }),
    ),
    overview: new Overview(access, services, () => todayInBrazil()),
    attachments: new Attachments(
      access,
      repositories.ledger,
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
    external: new ExternalServices(access, repositories.accounts, connectors),
    investmentMarket: new InvestmentMarket(
      access,
      repositories.investments,
      market,
      { id: randomUUID, today: () => todayInBrazil() },
    ),
  };
}
const runtime = globalThis as typeof globalThis & {
  vintilhaPersistentApplicationV6?: ReturnType<typeof composeApplication>;
};
export function application() {
  return (runtime.vintilhaPersistentApplicationV6 ??=
    composeApplication().catch(() => {
      delete runtime.vintilhaPersistentApplicationV6;
      throw new Error("Private application unavailable");
    }));
}
