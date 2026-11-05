import { z } from "zod";
import { ApplicationFailure } from "@/modules/access/application/access";
import {
  actionsIn,
  auditActions,
  auditCategories,
  type AuditAction,
  type AuditEvent,
} from "../domain/audit";
import {
  readinessOf,
  type PlatformOperations,
  type PlatformStatus,
  type ServiceProbe,
  type SystemFacts,
  type TenantObjectEraser,
} from "./platform";

import type {
  EmailCommand,
  EmailPanel,
} from "@/modules/email/application/panel";

export type { AuditAction, AuditEvent };
export interface AccessAccount {
  userId: string;
  role: "participant" | "administrator";
  blocked: boolean;
  mustChangePassword: boolean;
}
export interface AccountSession extends AccessAccount {
  sessionId: string;
}
export interface SessionAccess {
  identity(cookie: string | undefined): Promise<AccountSession>;
  administrator(cookie: string | undefined): Promise<AccountSession>;
}
export interface Participant extends AccessAccount {
  name: string;
  email: string;
  createdAt: string;
  twoFactorEnabled: boolean;
  activeSessions: number;
  /** Latest completed sign-in in the trail. Null when the person never signed in. */
  lastSignInAt: string | null;
}
export interface ParticipantDetail extends Participant {
  events: AuditEvent[];
}
export interface AdministrationOverview {
  checkedAt: string;
  participants: number;
  blocked: number;
  pending: number;
  twoFactorEnabled: number;
  activeSessions: number;
  signInsLast7Days: number;
  createdLast30Days: number;
  /** Fourteen days ending today, oldest first; days with no event are present with zeros. */
  activity: {
    day: string;
    accounts: number;
    security: number;
    access: number;
  }[];
  events: AuditEvent[];
}
const accessName = z.string().max(80).trim().min(1);
const accessEmail = z
  .email()
  .max(254)
  .transform((v) => v.toLowerCase());
export const initialAccess = z
  .object({
    name: accessName,
    email: accessEmail,
    password: z.string().min(12).max(128),
  })
  .strict();
const change = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
  })
  .strict()
  .refine((v) => v.currentPassword !== v.newPassword);
export type ParticipantMutation =
  | { action: "block" | "reactivate" | "revokeSessions" }
  | { action: "resetPassword"; password: string }
  | { action: "edit"; name: string; email: string };
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("block") }).strict(),
  z.object({ action: z.literal("reactivate") }).strict(),
  z.object({ action: z.literal("revokeSessions") }).strict(),
  z
    .object({
      action: z.literal("resetPassword"),
      password: z.string().min(12).max(128),
    })
    .strict(),
  z
    .object({
      action: z.literal("edit"),
      name: accessName,
      email: accessEmail,
    })
    .strict(),
]);
/** Deleting asks again for the administrator's password and for the account's own e-mail. */
const deletion = z
  .object({
    password: z.string().min(1).max(128),
    confirmation: accessEmail,
  })
  .strict();
export type ParticipantDeletion = z.infer<typeof deletion>;

const emailCommand = z
  .object({ action: z.enum(["pause", "resume", "retryFailed"]) })
  .strict();

const day = z.iso.date();
export const auditFilters = z
  .object({
    category: z.enum(auditCategories).optional(),
    action: z.enum(auditActions).optional(),
    account: z.uuid().optional(),
    from: day.optional(),
    to: day.optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .strict()
  .refine((v) => !v.from || !v.to || v.from <= v.to);
export type AuditFilters = z.infer<typeof auditFilters>;
export interface AuditQuery {
  actions?: readonly AuditAction[];
  account?: string;
  from?: string;
  to?: string;
  cursor?: { occurredAt: string; id: string };
  limit: number;
}
export interface AuditPage {
  events: AuditEvent[];
  nextCursor: string | null;
}
const exportLimit = 5000;
const encodeCursor = (event: AuditEvent) =>
  Buffer.from(JSON.stringify([event.occurredAt, event.id])).toString(
    "base64url",
  );
const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
function decodeCursor(value: string) {
  try {
    const [occurredAt, id] = cursorSchema.parse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
    return { occurredAt, id };
  } catch {
    throw new ApplicationFailure("invalid");
  }
}
function auditQuery(filters: AuditFilters): AuditQuery {
  const narrowed = filters.category ? actionsIn(filters.category) : undefined;
  // A category and an action that do not overlap match nothing, not everything.
  const actions = filters.action
    ? narrowed && !narrowed.includes(filters.action)
      ? []
      : [filters.action]
    : narrowed;
  return {
    actions,
    account: filters.account,
    from: filters.from,
    to: filters.to,
    cursor: filters.cursor ? decodeCursor(filters.cursor) : undefined,
    limit: filters.limit,
  };
}

export interface AdministrationRepository {
  list(actor: AccountSession): Promise<Participant[]>;
  get(actor: AccountSession, id: string): Promise<ParticipantDetail>;
  create(
    actor: AccountSession,
    input: z.infer<typeof initialAccess>,
  ): Promise<void>;
  update(
    actor: AccountSession,
    id: string,
    input: ParticipantMutation,
  ): Promise<void>;
  /** Erases the access account and its workspace; returns the tenant whose objects are now orphans. */
  delete(
    actor: AccountSession,
    id: string,
    input: ParticipantDeletion,
  ): Promise<{ tenantId: string }>;
  changePassword(
    actor: AccountSession,
    input: z.infer<typeof change>,
  ): Promise<void>;
  overview(actor: AccountSession): Promise<AdministrationOverview>;
  audit(actor: AccountSession, query: AuditQuery): Promise<AuditEvent[]>;
  emailPanel(actor: AccountSession): Promise<EmailPanel>;
  /** Atomic with its audit event, which exists only if something changed. Returns what changed. */
  emailCommand(actor: AccountSession, command: EmailCommand): Promise<number>;
}
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApplicationFailure("invalid");
  return result.data;
}
const unavailablePlatform = {
  probes: [] as readonly ServiceProbe[],
  facts: null as SystemFacts | null,
  objects: null as TenantObjectEraser | null,
};
export class Administration {
  constructor(
    private readonly access: SessionAccess,
    private readonly repository: AdministrationRepository,
    private readonly platform: {
      probes: readonly ServiceProbe[];
      facts: SystemFacts | null;
      objects: TenantObjectEraser | null;
    } = unavailablePlatform,
    private readonly clock: () => string = () => new Date().toISOString(),
  ) {}
  async list(cookie: string | undefined) {
    return this.repository.list(await this.access.administrator(cookie));
  }
  async get(cookie: string | undefined, id: string) {
    const actor = await this.access.administrator(cookie);
    return this.repository.get(actor, parse(z.uuid(), id));
  }
  async create(cookie: string | undefined, input: unknown) {
    const actor = await this.access.administrator(cookie);
    await this.repository.create(actor, parse(initialAccess, input));
  }
  async update(cookie: string | undefined, id: string, input: unknown) {
    const actor = await this.access.administrator(cookie);
    await this.repository.update(
      actor,
      parse(z.uuid(), id),
      parse(mutation, input),
    );
  }
  /**
   * Definitive and irreversible. The account is gone once the transaction commits; objects are
   * removed afterwards because storage cannot join it. If that step fails they stay unreadable,
   * since the data keys went with the workspace, and the caller is told cleanup is pending.
   */
  async delete(cookie: string | undefined, id: string, input: unknown) {
    const actor = await this.access.administrator(cookie);
    const { tenantId } = await this.repository.delete(
      actor,
      parse(z.uuid(), id),
      parse(deletion, input),
    );
    try {
      await this.platform.objects?.erase(tenantId);
      return { objectCleanupPending: false };
    } catch {
      return { objectCleanupPending: true };
    }
  }
  async changePassword(cookie: string | undefined, input: unknown) {
    const actor = await this.access.identity(cookie);
    await this.repository.changePassword(actor, parse(change, input));
  }
  async overview(cookie: string | undefined) {
    return this.repository.overview(await this.access.administrator(cookie));
  }
  async audit(cookie: string | undefined, input: unknown): Promise<AuditPage> {
    const actor = await this.access.administrator(cookie);
    const query = auditQuery(parse(auditFilters, input));
    // One extra row tells whether another page exists without a second count.
    const rows = await this.repository.audit(actor, {
      ...query,
      limit: query.limit + 1,
    });
    const events = rows.slice(0, query.limit);
    return {
      events,
      nextCursor:
        rows.length > query.limit ? encodeCursor(events.at(-1)!) : null,
    };
  }
  /** Bounded on purpose: an export that silently truncated would look like a complete trail. */
  async auditExport(cookie: string | undefined, input: unknown) {
    const actor = await this.access.administrator(cookie);
    const query = auditQuery(parse(auditFilters, input));
    const rows = await this.repository.audit(actor, {
      ...query,
      cursor: undefined,
      limit: exportLimit + 1,
    });
    if (rows.length > exportLimit) throw new ApplicationFailure("capacity");
    return rows;
  }
  async emailPanel(cookie: string | undefined) {
    return this.repository.emailPanel(await this.access.administrator(cookie));
  }
  async emailCommand(cookie: string | undefined, input: unknown) {
    const actor = await this.access.administrator(cookie);
    const { action } = parse(emailCommand, input);
    return { changed: await this.repository.emailCommand(actor, action) };
  }
  async status(cookie: string | undefined): Promise<PlatformStatus> {
    await this.access.administrator(cookie);
    return {
      checkedAt: this.clock(),
      services: await Promise.all(
        this.platform.probes.map((probe) => probe.check()),
      ),
    };
  }
  async operations(cookie: string | undefined): Promise<PlatformOperations> {
    await this.access.administrator(cookie);
    const { facts } = this.platform;
    if (!facts) throw new ApplicationFailure("serviceUnavailable");
    return { ...facts, readiness: readinessOf(facts) };
  }
}
export function destination(account: AccessAccount) {
  return account.mustChangePassword
    ? "/change-password"
    : account.role === "administrator"
      ? "/admin"
      : "/app";
}
