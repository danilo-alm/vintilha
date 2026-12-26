import { composeOpenFinance, createOpenFinanceConnector } from "./open-finance";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { databaseConfiguration } from "./runtime-config";
import { encryptionApplication } from "./encryption";
import { financialServices } from "./financial-services";
import { notificationRefresh } from "./notification-refresh";
import { RefreshMarks } from "@/modules/jobs/application/refresh-marks";
import { todayInBrazil } from "@/lib/brazil-date";
import { connectorForEmail, emailDelivery, emailDispatch } from "./email";
import { objectStorageApplication } from "./storage";
import { WorkerAccess, type TaskType } from "@/modules/jobs/application/access";
import { PostgresWorkerEligibility } from "@/adapters/jobs/authorization";
import { PersistentTasks } from "@/adapters/jobs/queue";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import {
  PostgresReportFiles,
  purgeExpiredReportObjects,
} from "@/adapters/postgres/report-files";
import { ReportFiles } from "@/modules/reports/application/files";
import {
  isApplicationFailure,
  type AccessContext,
} from "@/modules/access/application/access";
import { TenantObjectCipher } from "@/adapters/storage/object-storage";
import { ChromiumPdfRenderer } from "@/adapters/pdf/chromium";
import { formatWorkerPdf } from "@/adapters/pdf/report-document";
import { writeWorkerHealthFile } from "@/adapters/jobs/health-file";
import { BrapiTickerCatalog } from "@/adapters/connectors/brapi-ticker-catalog";
import { PostgresMarketArchive } from "@/adapters/postgres/market-archive";
import { MarketTickerCatalogSync } from "@/modules/market-data/application/ticker-catalog";
import { marketTickerCatalogConfiguration } from "./runtime-config";

export async function startWorker(
  env = process.env,
  options: { financeTransport?: typeof fetch } = {},
) {
  if (env.VINTILHA_APP_ENABLED !== "true")
    throw new Error("Private worker unavailable");
  const { connectionString } = databaseConfiguration("worker", env);
  const financeRevoker = createOpenFinanceConnector(
    env,
    options.financeTransport,
  );
  const catalogConfig = marketTickerCatalogConfiguration(env);
  const interval = z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(60000)
    .parse(env.WORKER_DISPATCH_INTERVAL_MS);
  // Change log retention (sincronizacao-por-entidades.md): older cursors reload the snapshot.
  const syncRetentionDays = z.coerce
    .number()
    .int()
    .min(1)
    .max(3650)
    .default(90)
    .parse(env.SYNC_CHANGE_RETENTION_DAYS);
  const financialPool = new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 5000,
  });
  const operationalPool = new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 5000,
  });
  const marketPool = catalogConfig.enabled
    ? new Pool({
        connectionString,
        max: 1,
        connectionTimeoutMillis: 5000,
      })
    : null;
  const tickerCatalogSync =
    marketPool && catalogConfig.enabled
      ? new MarketTickerCatalogSync(
          new BrapiTickerCatalog(catalogConfig.baseUrl),
          new PostgresMarketArchive(marketPool),
        )
      : null;
  const { tenantKeys, fileKeys, emailKeys, keys } =
    await encryptionApplication(env);
  const eligibility = new PostgresWorkerEligibility(operationalPool);
  const storage = objectStorageApplication(env);
  const instanceId = randomUUID();
  let failure: "queue" | "dispatch" | null = null;
  const queue = new PersistentTasks(connectionString, () => {
    failure = "queue";
  });
  const scoped = (owner: AccessContext, type: TaskType) => {
    const access = new WorkerAccess(owner, type, eligibility);
    const database = new TenantDatabase(financialPool, access, (tx, context) =>
      eligibility.hold(tx, context),
    );
    const services = financialServices(access, database, tenantKeys);
    return {
      ...services,
      openFinance: composeOpenFinance(
        access,
        database,
        tenantKeys,
        services,
        env,
        options.financeTransport,
      ).service,
      files: new ReportFiles(
        access,
        new PostgresReportFiles(database),
        services.reports,
        storage,
        new TenantObjectCipher(database, fileKeys, {
          purpose: "report-pdf-v1",
          read: "reports:read",
          write: "reports:write",
        }),
        new ChromiumPdfRenderer(env.PLAYWRIGHT_CHANNEL),
        formatWorkerPdf,
      ),
    };
  };
  const notificationMarks = new RefreshMarks({
    now: () => Date.now(),
    today: () => todayInBrazil(),
  });
  const notificationTask = (owner: AccessContext) =>
    notificationRefresh(
      { tenantId: owner.tenantId, actorId: owner.actorId },
      financialPool,
      eligibility,
      tenantKeys,
    );
  const refreshNotifications = async (owner: AccessContext) => {
    const task = notificationTask(owner);
    await notificationMarks.run(owner.tenantId, task.position, task.refresh);
  };
  const emailConnector = connectorForEmail(env);
  const email = emailDispatch(env, emailConnector, operationalPool, (message) =>
    queue.sendEmail(
      { tenantId: message.tenantId, actorId: message.actorId },
      message.id,
      message.attempts,
    ),
  );
  let cursor: string | undefined;
  let active: Promise<void> | undefined;
  let stopped = false;
  const heartbeat = () =>
    operationalPool.query(
      `INSERT INTO vintilha_jobs.instances(id,heartbeat_at,failure) VALUES($1,now(),$2)
    ON CONFLICT(id) DO UPDATE SET heartbeat_at=now(),failure=EXCLUDED.failure`,
      [instanceId, failure],
    );
  async function dispatch() {
    if (stopped) return;
    if (active) return active;
    active = (async () => {
      try {
        const targets = await eligibility.targets(cursor);
        for (const owner of targets) {
          if (financeRevoker.configured)
            await queue.send("finance.sync", owner);
          await queue.send("reports.refresh", owner);
          await queue.send("notifications.refresh", owner);
          try {
            const files = scoped(owner, "reports.pdf").files;
            for (const fileId of await files.pending())
              await queue.send("reports.pdf", owner, fileId);
          } catch (error) {
            if (!isApplicationFailure(error) || error.code !== "forbidden")
              throw error;
          }
        }
        cursor = targets.length === 100 ? targets.at(-1)!.tenantId : undefined;
        if (storage) {
          const { rows } = await operationalPool.query<{ space_id: string }>(
            "SELECT space_id FROM vintilha_jobs.erased_spaces ORDER BY checked_at NULLS FIRST, erased_at LIMIT 100",
          );
          for (const row of rows) {
            await storage.erase(row.space_id);
            await operationalPool.query(
              "UPDATE vintilha_jobs.erased_spaces SET checked_at=now() WHERE space_id=$1",
              [row.space_id],
            );
            await operationalPool.query(
              "DELETE FROM vintilha_jobs.erased_spaces WHERE space_id=$1 AND erased_at < now()-interval '7 days'",
              [row.space_id],
            );
          }
          // Keep re-erasing prefixes for a bounded period, including uploads completed after a crash.
        }
        // Every queued revocation is of a Polp consent: another provider must never receive its ID.
        if (financeRevoker.configured && financeRevoker.provider === "polp") {
          const revocations = await operationalPool.query<{
            id: string;
            external_id: string;
            attempts: number;
          }>(
            "SELECT id,external_id,attempts FROM vintilha_jobs.finance_revocations WHERE mode=$1 AND confirmed_at IS NULL AND next_attempt_at<=now() ORDER BY next_attempt_at LIMIT 10",
            [financeRevoker.mode],
          );
          for (const row of revocations.rows) {
            try {
              let externalId = row.external_id;
              if (externalId.startsWith("pending:")) {
                const recovered = await financeRevoker.findConsent(
                  externalId.slice("pending:".length),
                );
                if (!recovered) throw new Error("Revocation awaits recovery");
                externalId = recovered.externalId;
              }
              await financeRevoker.revoke(externalId);
              await operationalPool.query(
                "UPDATE vintilha_jobs.finance_revocations SET confirmed_at=now() WHERE id=$1",
                [row.id],
              );
            } catch {
              await operationalPool.query(
                "UPDATE vintilha_jobs.finance_revocations SET attempts=attempts+1,next_attempt_at=now()+interval '1 hour' WHERE id=$1",
                [row.id],
              );
            }
          }
          await operationalPool.query(
            "DELETE FROM vintilha_jobs.finance_revocations WHERE confirmed_at < now()-interval '7 days'",
          );
        }
        await email.run();
        await tickerCatalogSync?.runIfDue();
        await operationalPool.query(
          "SELECT vintilha_jobs.compact_sync_changes($1, 5000)",
          [syncRetentionDays],
        );
        if (storage) await purgeExpiredReportObjects(operationalPool, storage);
        failure = null;
        await heartbeat();
        await operationalPool.query(
          "UPDATE vintilha_jobs.instances SET dispatched_at=now() WHERE id=$1",
          [instanceId],
        );
        await operationalPool.query(
          "DELETE FROM vintilha_jobs.instances WHERE heartbeat_at < now()-interval '1 day'",
        );
      } catch {
        failure = "dispatch";
        await heartbeat().catch(() => {});
      }
    })().finally(() => {
      active = undefined;
    });
    return active;
  }
  try {
    await queue.start();
    await queue.consume("finance.sync", async (owner) => {
      await scoped(owner, "finance.sync").openFinance.runDue(undefined);
    });
    await queue.consume("reports.refresh", async (owner) => {
      await scoped(owner, "reports.refresh").reports.runDue(undefined);
    });
    await queue.consume("notifications.refresh", refreshNotifications);
    await queue.consume("reports.pdf", async (owner) => {
      await scoped(owner, "reports.pdf").files.generate(owner.fileId!);
      // The notice of a ready file does not wait for the next round. If it fails, that round makes
      // it: the file is already published and must not be generated again.
      await refreshNotifications(owner).catch(() => {});
    });
    await queue.consume("email.send", async (owner) => {
      const access = new WorkerAccess(
        { tenantId: owner.tenantId, actorId: owner.actorId },
        "email.send",
        eligibility,
      );
      const database = new TenantDatabase(
        financialPool,
        access,
        (tx, context) => eligibility.hold(tx, context),
      );
      await emailDelivery(access, database, emailKeys, emailConnector).deliver(
        owner.messageId!,
      );
    });
    await dispatch();
    if (env.WORKER_HEALTH_FILE)
      await writeWorkerHealthFile(env.WORKER_HEALTH_FILE, instanceId);
  } catch {
    await queue.stop().catch(() => {});
    await Promise.all([
      financialPool.end(),
      operationalPool.end(),
      marketPool?.end(),
    ]);
    if ("destroy" in keys) keys.destroy();
    storage?.close();
    throw new Error("Worker startup unavailable");
  }
  const timer = setInterval(() => {
    void dispatch();
  }, interval);
  const pulse = setInterval(() => {
    void heartbeat().catch(() => {
      failure = "queue";
    });
  }, 15000);
  return {
    dispatch,
    async stop() {
      stopped = true;
      clearInterval(timer);
      clearInterval(pulse);
      await active;
      await queue.stop();
      await operationalPool.query(
        "DELETE FROM vintilha_jobs.instances WHERE id=$1",
        [instanceId],
      );
      await Promise.all([
        financialPool.end(),
        operationalPool.end(),
        marketPool?.end(),
      ]);
      tenantKeys.clear();
      fileKeys.clear();
      emailKeys.clear();
      if ("destroy" in keys) keys.destroy();
      storage?.close();
    },
  };
}
