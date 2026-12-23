import { readEmailPanel } from "@/adapters/email/panel";
import type { EmailCommand } from "@/modules/email/application/panel";
import type { PoolClient } from "pg";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { ApplicationFailure } from "@/modules/access/application/access";
import type {
  AccountSession,
  AdministrationRepository,
  AuditEvent,
  AuditQuery,
  Participant,
  ParticipantDeletion,
  ParticipantDetail,
  ParticipantMutation,
} from "@/modules/administration/application/administration";
import type {
  NewAccess,
  RegistrationRepository,
} from "@/modules/access/application/registration";
import {
  auditCategory,
  type AuditAction,
} from "@/modules/administration/domain/audit";
import { EncryptedIdentityStore } from "./encrypted-store";

/** Trail dates follow the same time zone the screens format them in (src/i18n/request.ts). */
const auditTimeZone = "America/Maceio";
const failedConfirmationLimit = 5;
const failedConfirmationWindowMs = 15 * 60 * 1000;

interface EventRow {
  id: string;
  actor_id: string;
  target_id: string;
  action: AuditAction;
  occurred_at: Date;
}

/**
 * Identity-only adapter. It opens no financial repository and reads no financial table. The single
 * time it assumes a tenant is to erase that tenant as a whole, in `delete`, without reading it.
 */
export class PostgresAdministration
  implements AdministrationRepository, RegistrationRepository
{
  /** Stops a stolen session from using the deletion's confirmation to guess the password. */
  private readonly failedConfirmations = new Map<
    string,
    { count: number; until: number }
  >();
  constructor(private readonly store: EncryptedIdentityStore) {}
  private async guard(
    client: PoolClient,
    actor: AccountSession,
    administrator = true,
  ) {
    const account = await this.store.accessAccount(client, actor.userId);
    const [session] = await this.store.read(client, "session", [
      { field: "id", value: actor.sessionId },
    ]);
    if (
      !session ||
      session.data.userId !== actor.userId ||
      new Date(String(session.data.expiresAt)).getTime() <= Date.now()
    )
      throw new ApplicationFailure("unauthenticated");
    if (
      administrator &&
      (account.role !== "administrator" || account.mustChangePassword)
    )
      throw new ApplicationFailure("forbidden");
  }
  /** Decrypts every identity on purpose: this beta favors simple, correct reads over volume. */
  private async directory(client: PoolClient) {
    const users = new Map<
      string,
      Awaited<ReturnType<EncryptedIdentityStore["read"]>>[number]
    >();
    for (const user of await this.store.read(client, "user"))
      users.set(user.row.id, user);
    return users;
  }
  private async activeSessions(client: PoolClient) {
    const now = Date.now();
    const counts = new Map<string, number>();
    for (const { data } of await this.store.read(client, "session")) {
      if (new Date(String(data.expiresAt)).getTime() <= now) continue;
      const owner = String(data.userId);
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
    return counts;
  }
  private toEvent(
    row: EventRow,
    users: Awaited<ReturnType<PostgresAdministration["directory"]>>,
  ): AuditEvent {
    const nameOf = (id: string) => {
      const user = users.get(id);
      return user ? String(user.data.name) : null;
    };
    return {
      id: row.id,
      actorId: row.actor_id,
      targetId: row.target_id,
      action: row.action,
      occurredAt: row.occurred_at.toISOString(),
      actorName: nameOf(row.actor_id),
      targetName: nameOf(row.target_id),
    };
  }
  private async participants(client: PoolClient, id?: string) {
    const { rows } = await client.query(
      `SELECT a.user_id, a.blocked, a.must_change_password, a.created_at,
              (SELECT max(e.occurred_at) FROM vintilha_identity.audit_events e
                WHERE e.target_id = a.user_id AND e.action = 'session.started') AS last_sign_in
         FROM vintilha_identity.access_accounts a
        WHERE a.role = 'participant' AND ($1::uuid IS NULL OR a.user_id = $1::uuid)
        ORDER BY a.created_at DESC, a.user_id`,
      [id ?? null],
    );
    const users = await this.directory(client);
    const sessions = await this.activeSessions(client);
    return rows.map((row): Participant => {
      const user = users.get(row.user_id);
      if (!user) throw new Error("Identity unavailable");
      return {
        userId: row.user_id,
        role: "participant",
        name: String(user.data.name),
        email: String(user.data.email),
        blocked: row.blocked,
        mustChangePassword: row.must_change_password,
        createdAt: row.created_at.toISOString(),
        twoFactorEnabled: user.data.twoFactorEnabled === true,
        activeSessions: sessions.get(row.user_id) ?? 0,
        lastSignInAt: row.last_sign_in?.toISOString() ?? null,
      };
    });
  }
  async list(actor: AccountSession): Promise<Participant[]> {
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      return this.participants(client);
    });
  }
  async get(actor: AccountSession, id: string): Promise<ParticipantDetail> {
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      const [participant] = await this.participants(client, id);
      if (!participant) throw new ApplicationFailure("notFound");
      const { rows } = await client.query<EventRow>(
        `SELECT id, actor_id, target_id, action, occurred_at FROM vintilha_identity.audit_events
          WHERE target_id = $1 ORDER BY occurred_at DESC, id DESC LIMIT 30`,
        [id],
      );
      const users = await this.directory(client);
      return {
        ...participant,
        events: rows.map((row) => this.toEvent(row, users)),
      };
    });
  }
  async create(
    actor: AccountSession,
    input: { name: string; email: string; password: string },
  ) {
    const hash = await hashPassword(input.password);
    await this.store.transaction(async (client) => {
      await this.guard(client, actor);
      const { userId } = await this.store.createUser(
        client,
        input.email,
        input.name,
        hash,
      );
      await this.store.audit(
        client,
        actor.userId,
        userId,
        "participant.created",
      );
    });
  }
  /** The person chose this password, so nothing asks for another one at the first sign-in. */
  async register(input: NewAccess) {
    const hash = await hashPassword(input.password);
    await this.store.transaction(async (client) => {
      const { userId } = await this.store.createUser(
        client,
        input.email,
        input.name,
        hash,
      );
      await client.query(
        "UPDATE vintilha_identity.access_accounts SET must_change_password=false WHERE user_id=$1",
        [userId],
      );
      // Their own act: author and target are the same person.
      await this.store.audit(client, userId, userId, "participant.created");
    });
  }
  async update(actor: AccountSession, id: string, input: ParticipantMutation) {
    const hash =
      input.action === "resetPassword"
        ? await hashPassword(input.password)
        : undefined;
    await this.store.transaction(async (client) => {
      await this.guard(client, actor);
      const { rows } = await client.query(
        "SELECT user_id FROM vintilha_identity.access_accounts WHERE user_id=$1 AND role='participant' FOR UPDATE",
        [id],
      );
      if (!rows.length) throw new ApplicationFailure("notFound");
      if (input.action === "edit") {
        await this.edit(client, actor, id, input);
        return;
      }
      if (input.action === "resetPassword") {
        const credential = (
          await this.store.read(client, "account", [
            { field: "userId", value: id },
          ])
        ).find((v) => v.data.providerId === "credential");
        if (!credential) throw new Error("Credential unavailable");
        if (
          await verifyPassword({
            hash: String(credential.data.password),
            password: input.password,
          })
        )
          throw new ApplicationFailure("invalid");
        await this.store.put(
          client,
          "account",
          {
            ...credential.data,
            password: hash,
            updatedAt: new Date().toISOString(),
          },
          credential.row,
        );
        await client.query(
          "UPDATE vintilha_identity.access_accounts SET must_change_password=true, auth_valid_after=$2 WHERE user_id=$1",
          [id, Date.now()],
        );
      } else if (input.action === "revokeSessions") {
        await client.query(
          "UPDATE vintilha_identity.access_accounts SET auth_valid_after=$2 WHERE user_id=$1",
          [id, Date.now()],
        );
      } else {
        await client.query(
          "UPDATE vintilha_identity.access_accounts SET blocked=$2, auth_valid_after=$3 WHERE user_id=$1",
          [id, input.action === "block", Date.now()],
        );
      }
      // Reset/block/revoke invalidate sessions already issued; reactivation never revives them.
      await client.query(
        "DELETE FROM vintilha_identity.records WHERE model='session' AND owner_id=$1",
        [id],
      );
      for (const item of await this.store.read(client, "verification", [
        { field: "userId", value: id },
      ])) {
        if (item.data.value === id)
          await this.store.remove(client, "verification", item.row.id);
      }
      await this.store.audit(
        client,
        actor.userId,
        id,
        input.action === "block"
          ? "participant.blocked"
          : input.action === "reactivate"
            ? "participant.reactivated"
            : input.action === "revokeSessions"
              ? "participant.sessions_revoked"
              : "participant.password_reset",
      );
    });
  }
  /** Sessions survive: changing how a person is identified does not end what they are doing. */
  private async edit(
    client: PoolClient,
    actor: AccountSession,
    id: string,
    input: { name: string; email: string },
  ) {
    const [user] = await this.store.read(client, "user", [
      { field: "id", value: id },
    ]);
    if (!user) throw new ApplicationFailure("notFound");
    if (user.data.name === input.name && user.data.email === input.email)
      return;
    if (user.data.email !== input.email) {
      const duplicate = await client.query(
        "SELECT 1 FROM vintilha_identity.records WHERE model='user' AND lookup=$1 AND id<>$2",
        [input.email, id],
      );
      if (duplicate.rows.length) throw new ApplicationFailure("conflict");
    }
    await this.store.put(
      client,
      "user",
      {
        ...user.data,
        name: input.name,
        email: input.email,
        updatedAt: new Date().toISOString(),
      },
      user.row,
    );
    await this.store.audit(client, actor.userId, id, "participant.updated");
  }
  private assertConfirmationAllowed(actor: AccountSession) {
    const failed = this.failedConfirmations.get(actor.userId);
    if (!failed) return;
    if (failed.until <= Date.now())
      this.failedConfirmations.delete(actor.userId);
    else if (failed.count >= failedConfirmationLimit)
      throw new ApplicationFailure("capacity");
  }
  private recordFailedConfirmation(actor: AccountSession) {
    const failed = this.failedConfirmations.get(actor.userId);
    this.failedConfirmations.set(actor.userId, {
      count: (failed?.count ?? 0) + 1,
      until: failed?.until ?? Date.now() + failedConfirmationWindowMs,
    });
  }
  /**
   * Irreversible, and atomic with its audit event. Removes every identity record and, by cascade,
   * the whole workspace with its data keys, without reading any of it. The migration keeps the
   * administrator's row undeletable and the trail free of references to what is gone.
   */
  async delete(
    actor: AccountSession,
    id: string,
    input: ParticipantDeletion,
  ): Promise<{ tenantId: string }> {
    this.assertConfirmationAllowed(actor);
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      const credential = (
        await this.store.read(client, "account", [
          { field: "userId", value: actor.userId },
        ])
      ).find((item) => item.data.providerId === "credential");
      if (
        !credential ||
        !(await verifyPassword({
          hash: String(credential.data.password),
          password: input.password,
        }))
      ) {
        this.recordFailedConfirmation(actor);
        throw new ApplicationFailure("forbidden");
      }
      this.failedConfirmations.delete(actor.userId);
      const { rows } = await client.query(
        "SELECT user_id FROM vintilha_identity.access_accounts WHERE user_id=$1 AND role='participant' FOR UPDATE",
        [id],
      );
      if (!rows.length) throw new ApplicationFailure("notFound");
      const [user] = await this.store.read(client, "user", [
        { field: "id", value: id },
      ]);
      if (!user) throw new ApplicationFailure("notFound");
      if (user.data.email !== input.confirmation)
        throw new ApplicationFailure("invalid");
      const tenantId = user.row.tenant_id;
      await client.query("SET CONSTRAINTS ALL DEFERRED");
      await client.query("SELECT set_config('vintilha.tenant_id',$1,true)", [
        tenantId,
      ]);
      await client.query(
        "DELETE FROM vintilha.tenants WHERE id=$1 AND owner_user_id=$2",
        [tenantId, id],
      );
      await client.query("SELECT set_config('vintilha.tenant_id','',true)");
      await client.query(
        "DELETE FROM vintilha_identity.records WHERE owner_id=$1",
        [id],
      );
      await client.query(
        "DELETE FROM vintilha_identity.access_accounts WHERE user_id=$1 AND role='participant'",
        [id],
      );
      await this.store.remove(client, "user", id);
      await this.store.audit(client, actor.userId, id, "participant.deleted");
      return { tenantId };
    });
  }
  async changePassword(
    actor: AccountSession,
    input: { currentPassword: string; newPassword: string },
  ) {
    const hash = await hashPassword(input.newPassword);
    await this.store.transaction(async (client) => {
      await this.guard(client, actor, false);
      const credential = (
        await this.store.read(client, "account", [
          { field: "userId", value: actor.userId },
        ])
      ).find((v) => v.data.providerId === "credential");
      if (
        !credential ||
        !(await verifyPassword({
          hash: String(credential.data.password),
          password: input.currentPassword,
        })) ||
        // The provider normalizes Unicode. Reject an effectively identical
        // password even when its literal spelling differs from the initial one.
        (await verifyPassword({
          hash: String(credential.data.password),
          password: input.newPassword,
        }))
      )
        throw new ApplicationFailure("invalid");
      await this.store.put(
        client,
        "account",
        {
          ...credential.data,
          password: hash,
          updatedAt: new Date().toISOString(),
        },
        credential.row,
      );
      await client.query(
        "UPDATE vintilha_identity.access_accounts SET must_change_password=false, auth_valid_after=$2 WHERE user_id=$1",
        [actor.userId, Date.now()],
      );
      // Force a fresh login with the chosen password, atomically with clearing the flag.
      await client.query(
        "DELETE FROM vintilha_identity.records WHERE model='session' AND owner_id=$1",
        [actor.userId],
      );
      for (const item of await this.store.read(client, "verification", [
        { field: "userId", value: actor.userId },
      ])) {
        if (item.data.value === actor.userId)
          await this.store.remove(client, "verification", item.row.id);
      }
      await this.store.audit(
        client,
        actor.userId,
        actor.userId,
        "password.changed",
      );
    });
  }
  async overview(actor: AccountSession) {
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      const { rows } = await client.query(
        "SELECT count(*)::int AS participants, count(*) FILTER (WHERE blocked)::int AS blocked, count(*) FILTER (WHERE must_change_password)::int AS pending, count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS created FROM vintilha_identity.access_accounts WHERE role='participant'",
      );
      const signIns = await client.query(
        "SELECT count(*)::int AS total FROM vintilha_identity.audit_events e JOIN vintilha_identity.access_accounts a ON a.user_id = e.target_id WHERE a.role='participant' AND e.action='session.started' AND e.occurred_at > now() - interval '7 days'",
      );
      const activity = await client.query<{
        day: string;
        action: AuditAction;
        total: number;
      }>(
        `SELECT to_char(occurred_at AT TIME ZONE $1, 'YYYY-MM-DD') AS day, action, count(*)::int AS total
           FROM vintilha_identity.audit_events
          WHERE occurred_at >= (date_trunc('day', now() AT TIME ZONE $1) - interval '13 days') AT TIME ZONE $1
          GROUP BY 1, 2`,
        [auditTimeZone],
      );
      const days = await client.query<{ day: string }>(
        `SELECT to_char(d, 'YYYY-MM-DD') AS day
           FROM generate_series(date_trunc('day', now() AT TIME ZONE $1) - interval '13 days',
                                date_trunc('day', now() AT TIME ZONE $1), interval '1 day') d`,
        [auditTimeZone],
      );
      const events = await client.query<EventRow>(
        "SELECT id,actor_id,target_id,action,occurred_at FROM vintilha_identity.audit_events ORDER BY occurred_at DESC,id DESC LIMIT 8",
      );
      const users = await this.directory(client);
      const participants = await this.participants(client);
      return {
        participants: rows[0].participants as number,
        blocked: rows[0].blocked as number,
        pending: rows[0].pending as number,
        createdLast30Days: rows[0].created as number,
        signInsLast7Days: signIns.rows[0].total as number,
        twoFactorEnabled: participants.filter((v) => v.twoFactorEnabled).length,
        activeSessions: participants.reduce(
          (total, v) => total + v.activeSessions,
          0,
        ),
        checkedAt: new Date().toISOString(),
        activity: days.rows.map(({ day }) => {
          const totals = { day, accounts: 0, security: 0, access: 0 };
          for (const row of activity.rows)
            if (row.day === day) totals[auditCategory(row.action)] += row.total;
          return totals;
        }),
        events: events.rows.map((row) => this.toEvent(row, users)),
      };
    });
  }
  async emailPanel(actor: AccountSession) {
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      return readEmailPanel(client);
    });
  }
  /** Repeats and pauses are idempotent: a second click changes nothing and audits nothing. */
  async emailCommand(actor: AccountSession, command: EmailCommand) {
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      let changed: number;
      if (command === "retryFailed") {
        const { rows } = await client.query<{ changed: number }>(
          "SELECT vintilha_jobs.email_retry_failed(100) AS changed",
        );
        changed = rows[0]!.changed;
      } else {
        const { rows } = await client.query<{ changed: boolean }>(
          "SELECT vintilha_jobs.email_set_paused($1) AS changed",
          [command === "pause"],
        );
        changed = rows[0]!.changed ? 1 : 0;
      }
      if (changed)
        await this.store.audit(
          client,
          actor.userId,
          actor.userId,
          command === "pause"
            ? "email.paused"
            : command === "resume"
              ? "email.resumed"
              : "email.retried",
        );
      return changed;
    });
  }
  async audit(actor: AccountSession, query: AuditQuery): Promise<AuditEvent[]> {
    return this.store.transaction(async (client) => {
      await this.guard(client, actor);
      if (query.actions && !query.actions.length) return [];
      const values: unknown[] = [];
      const where: string[] = [];
      const add = (clause: (position: number) => string, value: unknown) => {
        values.push(value);
        where.push(clause(values.length));
      };
      if (query.actions)
        add((n) => `action = ANY($${n}::text[])`, query.actions);
      if (query.account)
        add((n) => `(actor_id = $${n} OR target_id = $${n})`, query.account);
      if (query.from)
        add(
          (n) =>
            `occurred_at >= ($${n}::date)::timestamp AT TIME ZONE '${auditTimeZone}'`,
          query.from,
        );
      if (query.to)
        add(
          (n) =>
            `occurred_at < ($${n}::date + 1)::timestamp AT TIME ZONE '${auditTimeZone}'`,
          query.to,
        );
      if (query.cursor) {
        values.push(query.cursor.occurredAt, query.cursor.id);
        where.push(
          `(occurred_at, id) < ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
        );
      }
      values.push(query.limit);
      const { rows } = await client.query<EventRow>(
        `SELECT id, actor_id, target_id, action, occurred_at
           FROM vintilha_identity.audit_events
          ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
          ORDER BY occurred_at DESC, id DESC LIMIT $${values.length}`,
        values,
      );
      const users = await this.directory(client);
      return rows.map((row) => this.toEvent(row, users));
    });
  }
}
