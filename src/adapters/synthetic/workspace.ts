import { randomBytes, randomUUID } from "node:crypto";
import {
  ApplicationFailure,
  type AccountCapability,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Account, AccountRecord } from "@/modules/accounts/domain/account";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import {
  emptyLedgerState,
  type LedgerState,
  type RemovedEntry,
} from "@/modules/transactions/domain/ledger";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";

const lifetimeMs = 2 * 60 * 60 * 1000;
interface Workspace {
  actorId: string;
  tenantId: string;
  expiresAt: number;
  capabilities: readonly AccountCapability[];
  accounts: Map<string, Account>;
  ledger: LedgerState;
  /** Tombstones, as storage keeps them: the undo of a removal reads them. */
  removed: Map<string, RemovedEntry>;
}

/** Volatile synthetic adapter. Invented examples only; no real authentication or disk. */
export class SyntheticWorkspace
  implements IdentityAccess, AccountRepository, LedgerRepository
{
  private readonly sessions = new Map<string, Workspace>();
  private readonly accountRequests = new WeakMap<
    Map<string, Account>,
    Map<string, { fingerprint: string; id: string }>
  >();
  // Contexts are issued here, never reconstructed from client-supplied tenant/actor IDs.
  private readonly grants = new WeakMap<
    AccessContext,
    { token: string; capability: AccountCapability }
  >();

  constructor(private readonly now: () => number = Date.now) {}

  start() {
    for (const [token, workspace] of this.sessions) {
      if (workspace.expiresAt <= this.now()) this.sessions.delete(token);
    }
    if (this.sessions.size >= 100) throw new ApplicationFailure("capacity");
    const token = randomBytes(32).toString("base64url");
    this.sessions.set(token, {
      actorId: randomUUID(),
      tenantId: randomUUID(),
      expiresAt: this.now() + lifetimeMs,
      capabilities: [
        "accounts:read",
        "accounts:write",
        "ledger:read",
        "ledger:write",
        "balances:read",
        "balances:write",
        "cards:read",
        "cards:write",
        "planning:read",
        "planning:write",
        "investments:read",
        "investments:write",
        "sharing:read",
        "sharing:write",
        "notifications:read",
        "notifications:write",
        "reports:read",
        "reports:write",
        "tokens:read",
        "tokens:write",
      ],
      accounts: new Map(),
      ledger: emptyLedgerState(),
      removed: new Map(),
    });
    return { token, maxAge: lifetimeMs / 1000 };
  }

  end(token: string | undefined) {
    if (token) this.sessions.delete(token);
  }

  private session(token: string | undefined) {
    const workspace = token ? this.sessions.get(token) : undefined;
    if (!workspace || workspace.expiresAt <= this.now()) {
      if (token) this.sessions.delete(token);
      throw new ApplicationFailure("unauthenticated");
    }
    return workspace;
  }

  async authorize(
    token: string | undefined,
    capability: AccountCapability,
  ): Promise<AccessContext> {
    const workspace = this.session(token);
    if (!workspace.capabilities.includes(capability))
      throw new ApplicationFailure("forbidden");
    const context = Object.freeze({
      actorId: workspace.actorId,
      tenantId: workspace.tenantId,
    });
    this.grants.set(context, { token: token!, capability });
    return context;
  }

  private scoped(context: AccessContext, write = false) {
    const grant = this.grants.get(context);
    if (!grant) throw new ApplicationFailure("forbidden");
    const workspace = this.session(grant.token);
    if (
      workspace.actorId !== context.actorId ||
      workspace.tenantId !== context.tenantId ||
      (write
        ? grant.capability !== "accounts:write"
        : !grant.capability.startsWith("accounts:"))
    )
      throw new ApplicationFailure("forbidden");
    return workspace.accounts;
  }

  async verify(context: AccessContext, capability: AccountCapability) {
    if (this.grants.get(context)?.capability !== capability)
      throw new ApplicationFailure("forbidden");
    if (capability.startsWith("accounts:"))
      this.scoped(context, capability === "accounts:write");
    else if (capability.startsWith("ledger:"))
      this.ledgerScope(context, capability === "ledger:write");
    else {
      // Other resources only need the issued grant to still match a live session.
      const grant = this.grants.get(context)!;
      const workspace = this.session(grant.token);
      if (
        workspace.tenantId !== context.tenantId ||
        workspace.actorId !== context.actorId
      )
        throw new ApplicationFailure("forbidden");
    }
  }

  private ledgerScope(context: AccessContext, write = false) {
    const grant = this.grants.get(context);
    if (!grant) throw new ApplicationFailure("forbidden");
    const workspace = this.session(grant.token);
    if (
      workspace.tenantId !== context.tenantId ||
      workspace.actorId !== context.actorId ||
      (write
        ? grant.capability !== "ledger:write"
        : !grant.capability.startsWith("ledger:"))
    )
      throw new ApplicationFailure("forbidden");
    return workspace;
  }

  async readLedger(context: AccessContext) {
    return structuredClone(this.ledgerScope(context).ledger);
  }

  async changeLedger<T>(
    context: AccessContext,
    change: (state: LedgerState, removed: RemovedEntry | null) => T,
    options?: { removedEntryId?: string },
  ): Promise<T> {
    const workspace = this.ledgerScope(context, true);
    const before = workspace.ledger;
    const next = structuredClone(before);
    const result = change(
      next,
      structuredClone(
        workspace.removed.get(options?.removedEntryId ?? "") ?? null,
      ),
    );
    const kept = new Set(next.entries.map((entry) => entry.id));
    for (const id of kept) workspace.removed.delete(id);
    for (const entry of before.entries)
      if (!kept.has(entry.id))
        workspace.removed.set(entry.id, {
          entry,
          attachments: before.attachments.filter(
            (item) => item.entryId === entry.id,
          ),
          removedAt: new Date(this.now()).toISOString(),
        });
    workspace.ledger = next;
    return structuredClone(result);
  }

  async list(context: AccessContext) {
    return Array.from(this.scoped(context).values(), (account) => ({
      ...account,
    }));
  }

  async find(context: AccessContext, id: string) {
    const account = this.scoped(context).get(id);
    return account ? { ...account } : undefined;
  }

  async create(
    context: AccessContext,
    record: AccountRecord,
    requestId?: string,
  ) {
    const { archived, sortOrder, ...details } = record;
    void sortOrder;
    const accounts = this.scoped(context, true);
    const requests =
      this.accountRequests.get(accounts) ??
      new Map<string, { fingerprint: string; id: string }>();
    this.accountRequests.set(accounts, requests);
    const fingerprint = JSON.stringify(details);
    const previous = requestId ? requests.get(requestId) : undefined;
    if (previous) {
      if (previous.fingerprint !== fingerprint)
        throw new ApplicationFailure("conflict");
      return { ...accounts.get(previous.id)! };
    }
    if (accounts.size >= 50) throw new ApplicationFailure("capacity");
    const account: Account = {
      ...details,
      id: randomUUID(),
      tenantId: context.tenantId,
      archived,
      version: 1,
    };
    accounts.set(account.id, account);
    if (requestId) requests.set(requestId, { fingerprint, id: account.id });
    return { ...account };
  }

  async update(
    context: AccessContext,
    id: string,
    version: number,
    change: (current: AccountRecord) => AccountRecord,
  ) {
    const accounts = this.scoped(context, true);
    const account = accounts.get(id);
    if (!account) throw new ApplicationFailure("notFound");
    const { id: _id, tenantId, version: current, ...record } = account;
    void _id;
    const next = change(record);
    if (current !== version)
      throw new ApplicationFailure("conflict", {
        collection: "accounts.accounts",
        id,
      });
    const updated = { ...next, id, tenantId, version: current + 1 };
    accounts.set(id, updated);
    return { ...updated };
  }
}
