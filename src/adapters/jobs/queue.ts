import { PgBoss } from "pg-boss";
import { z } from "zod";
import {
  isApplicationFailure,
  type AccessContext,
} from "@/modules/access/application/access";
import type { TaskType } from "@/modules/jobs/application/access";

const payload = z
  .object({
    v: z.literal(1),
    tenantId: z.string().uuid(),
    actorId: z.string().uuid(),
    fileId: z.string().uuid().optional(),
    messageId: z.string().uuid().optional(),
  })
  .strict();
export type TaskPayload = z.infer<typeof payload>;
export class PersistentTasks {
  private readonly boss: PgBoss;
  constructor(connectionString: string, onFailure: () => void) {
    this.boss = new PgBoss({
      connectionString,
      schema: "vintilha_queue",
      max: 3,
      migrate: false,
      reindex: false,
      schedule: false,
      registerInstance: false,
      persistWarnings: false,
      useListenNotify: false,
      connectionTimeoutMillis: 5000,
    });
    this.boss.on("error", onFailure);
  }
  async start() {
    await this.boss.start();
  }
  async send(type: TaskType, owner: AccessContext, fileId?: string) {
    await this.boss.send(
      type,
      { v: 1, ...owner, ...(fileId ? { fileId } : {}) },
      {
        singletonKey: `${owner.tenantId}:${fileId ?? type}`,
        singletonSeconds: 30,
      },
    );
  }
  /** One job per attempt: the outbox row, not the queue, owns attempts, backoff and recovery. */
  async sendEmail(owner: AccessContext, messageId: string, attempts: number) {
    await this.boss.send(
      "email.send",
      {
        v: 1,
        tenantId: owner.tenantId,
        actorId: owner.actorId,
        messageId,
      },
      { singletonKey: `email:${messageId}:${attempts}`, singletonSeconds: 30 },
    );
  }
  async consume(type: TaskType, handler: (job: TaskPayload) => Promise<void>) {
    await this.boss.work(
      type,
      { batchSize: 1, pollingIntervalSeconds: 0.5 },
      async (jobs) => {
        for (const job of jobs) {
          const parsed = payload.safeParse(job.data);
          if (
            !parsed.success ||
            (type === "reports.pdf" && !parsed.data.fileId) ||
            (type === "email.send" && !parsed.data.messageId)
          )
            throw new Error("Invalid task reference");
          try {
            await handler(parsed.data);
          } catch (error) {
            if (
              isApplicationFailure(error) &&
              [
                "forbidden",
                "notFound",
                "invalid",
                "passwordChangeRequired",
              ].includes(error.code)
            )
              continue;
            // pg-boss persists thrown errors. Never give it a vendor error or private result.
            throw new Error("Task unavailable");
          }
        }
      },
    );
  }
  async stop() {
    await this.boss.stop({ graceful: true, timeout: 45000 });
  }
}
