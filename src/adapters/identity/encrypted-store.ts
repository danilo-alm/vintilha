import { createHmac, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { EncryptionService } from "@/modules/protection/application/encryption";
import { ProtectionFailure } from "@/modules/protection/application/encryption";
import { z } from "zod";
import { ProvisioningFailure } from "@/modules/access/application/provisioning";
import { provisioningPersistenceFailure } from "./provisioning-errors";
import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/application/access";
import type {
  AccessAccount,
  AuditAction,
} from "@/modules/administration/application/administration";

export type IdentityData = Record<string, unknown>;
const models = ["user", "account", "session", "verification", "twoFactor"];
interface Row {
  model: string;
  id: string;
  tenant_id: string;
  owner_id: string | null;
  lookup: string | null;
  version: number;
  envelope: string;
}

/** Identity-specific storage; financial repositories cannot query through it.
 *  Updates are serialized in PostgreSQL, including guarded TOTP counters/consume.
 *  The first implementation favors correctness over auth-volume optimization. */
export class EncryptedIdentityStore {
  constructor(
    private readonly pool: Pool,
    private readonly encryption: EncryptionService,
    private readonly indexKey: Uint8Array,
    private readonly installationId: string,
  ) {
    if (
      indexKey.length !== 32 ||
      !z.string().uuid().safeParse(installationId).success
    )
      throw new Error("Identity protection configuration unavailable");
  }
  private model(model: string) {
    if (!models.includes(model)) throw new Error("Unsupported identity model");
  }
  private lookup(model: string, data: IdentityData): string | null {
    if (model === "user")
      return typeof data.email === "string" ? data.email.toLowerCase() : null;
    const value =
      model === "session"
        ? data.token
        : model === "verification"
          ? data.identifier
          : undefined;
    if (typeof value !== "string") return null;
    return createHmac("sha256", this.indexKey)
      .update(JSON.stringify(["vintilha-identity-lookup", 1, model, value]))
      .digest("hex");
  }
  async transaction<T>(
    operation: (client: PoolClient) => Promise<T>,
    provisioning = false,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(842715390124::bigint)");
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      if (provisioning) throw provisioningPersistenceFailure(error);
      if (error instanceof ProtectionFailure || isApplicationFailure(error))
        throw error;
      throw new Error("Identity persistence unavailable");
    } finally {
      client.release();
    }
  }
  /**
   * Reads without entering the single line every identity write waits in, so checking a session
   * never waits for other people. One snapshot answers all queries, and PostgreSQL refuses writes.
   */
  async reading<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      if (error instanceof ProtectionFailure || isApplicationFailure(error))
        throw error;
      throw new Error("Identity persistence unavailable");
    } finally {
      client.release();
    }
  }
  private scope(row: Pick<Row, "tenant_id" | "id" | "model" | "version">) {
    return {
      tenantId: row.tenant_id,
      entityId: row.id,
      purpose: `identity-${row.model.toLowerCase()}`,
      version: row.version,
    };
  }
  async read(
    client: PoolClient,
    model: string,
    where: readonly {
      field: string;
      value: unknown;
      operator?: string;
      connector?: string;
      mode?: string;
    }[] = [],
  ) {
    this.model(model);
    let condition = "model = $1";
    const values: unknown[] = [model];
    // Narrow safe equality candidates only when no OR can broaden the result.
    // All predicates and pagination are still applied after authenticated opening.
    if (!where.some((item) => item.connector === "OR")) {
      for (const item of where) {
        if ((item.operator ?? "eq") !== "eq" || typeof item.value !== "string")
          continue;
        let column: string | undefined,
          value: unknown = item.value;
        if (item.field === "id" && z.string().uuid().safeParse(value).success)
          column = "id";
        if (
          item.field === "userId" &&
          z.string().uuid().safeParse(value).success
        )
          column = "owner_id";
        if (model === "user" && item.field === "email") {
          column = "lookup";
          value = item.value.toLowerCase();
        }
        if (
          (model === "session" && item.field === "token") ||
          (model === "verification" && item.field === "identifier")
        ) {
          column = "lookup";
          value = this.lookup(model, { [item.field]: item.value });
        }
        if (column) {
          values.push(value);
          condition += ` AND ${column} = $${values.length}`;
        }
      }
    }
    const { rows } = await client.query<Row>(
      `SELECT * FROM vintilha_identity.records WHERE ${condition}`,
      values,
    );
    const result: { row: Row; data: IdentityData }[] = [];
    for (const row of rows) {
      const bytes = await this.encryption.open(this.scope(row), row.envelope);
      const data: IdentityData = JSON.parse(
        Buffer.from(bytes).toString("utf8"),
      );
      if (
        data.id !== row.id ||
        (data.userId ?? null) !== row.owner_id ||
        this.lookup(model, data) !== row.lookup
      )
        throw new ProtectionFailure("integrity");
      result.push({ row, data });
    }
    return result;
  }
  async put(
    client: PoolClient,
    model: string,
    data: IdentityData,
    previous?: Row,
    userTenantId?: string,
  ) {
    this.model(model);
    // MFA and trusted-device verification values refer to a user. Bind these
    // records to the existing owner column so revocation filters in PostgreSQL
    // without opening unrelated authentication challenges.
    if (model === "verification" && z.uuid().safeParse(data.value).success) {
      const subject = await client.query(
        "SELECT id FROM vintilha_identity.records WHERE model='user' AND id=$1",
        [data.value],
      );
      if (subject.rows.length === 1) data = { ...data, userId: data.value };
    }
    if ((model === "session" || model === "verification") && data.userId) {
      await this.accessAccount(client, String(data.userId));
      const { rows } = await client.query(
        "SELECT auth_valid_after FROM vintilha_identity.access_accounts WHERE user_id=$1",
        [data.userId],
      );
      if (
        !Number.isSafeInteger(data.authorizationStartedAt) ||
        Number(data.authorizationStartedAt) <= Number(rows[0]?.auth_valid_after)
      )
        throw new ApplicationFailure("unauthenticated");
    }
    if (!z.string().uuid().safeParse(data.id).success)
      throw new Error("Invalid identity ID");
    let tenantId = previous?.tenant_id ?? userTenantId ?? this.installationId;
    if (model !== "user" && data.userId) {
      const owner = await client.query<Row>(
        "SELECT * FROM vintilha_identity.records WHERE model = 'user' AND id = $1::uuid",
        [data.userId],
      );
      if (owner.rows.length !== 1) throw new Error("Missing identity owner");
      tenantId = owner.rows[0]!.tenant_id;
    }
    if (model === "user" && !previous && !userTenantId)
      throw new Error("Explicit provisioning required");
    if (previous && data.id !== previous.id)
      throw new Error("Identity cannot change");
    if (previous && (data.userId ?? null) !== previous.owner_id)
      throw new Error("Identity owner cannot change");
    const row = {
      model,
      id: data.id as string,
      tenant_id: tenantId,
      version: (previous?.version ?? 0) + 1,
    };
    const envelope = await this.encryption.seal(
      this.scope(row),
      Buffer.from(JSON.stringify(data)),
    );
    await client.query(
      "INSERT INTO vintilha_identity.records(model,id,tenant_id,owner_id,lookup,version,envelope) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (model,id) DO UPDATE SET owner_id=EXCLUDED.owner_id, lookup=EXCLUDED.lookup, version=EXCLUDED.version, envelope=EXCLUDED.envelope",
      [
        model,
        row.id,
        tenantId,
        data.userId ?? null,
        this.lookup(model, data),
        row.version,
        envelope,
      ],
    );
    // A new session is a completed sign-in, past any MFA challenge; renewals are not.
    if (model === "session" && !previous && data.userId)
      await this.audit(
        client,
        String(data.userId),
        String(data.userId),
        "session.started",
      );
    return data;
  }
  async remove(client: PoolClient, model: string, id: string) {
    await client.query(
      "DELETE FROM vintilha_identity.records WHERE model=$1 AND id=$2::uuid",
      [model, id],
    );
  }
  async accessAccount(
    client: PoolClient,
    userId: string,
  ): Promise<AccessAccount> {
    const { rows } = await client.query(
      "SELECT user_id, role, blocked, must_change_password FROM vintilha_identity.access_accounts WHERE user_id=$1::uuid",
      [userId],
    );
    const row = rows[0];
    if (!row || row.blocked) throw new ApplicationFailure("forbidden");
    return {
      userId: row.user_id,
      role: row.role,
      blocked: row.blocked,
      mustChangePassword: row.must_change_password,
    };
  }
  async account(userId: string) {
    return this.reading((client) => this.accessAccount(client, userId));
  }
  async audit(
    client: PoolClient,
    actorId: string,
    targetId: string,
    action: AuditAction,
  ) {
    await client.query(
      "INSERT INTO vintilha_identity.audit_events(id,actor_id,target_id,action) VALUES ($1,$2,$3,$4)",
      [randomUUID(), actorId, targetId, action],
    );
  }
  async owner(userId: string) {
    return this.reading(async (client) => {
      const account = await this.accessAccount(client, userId);
      if (account.role !== "participant")
        throw new ApplicationFailure("forbidden");
      if (account.mustChangePassword)
        throw new ApplicationFailure("passwordChangeRequired");
      const [user] = await this.read(client, "user", [
        { field: "id", value: userId },
      ]);
      if (!user || user.data.blocked === true) return null;
      return { actorId: userId, tenantId: user.row.tenant_id };
    });
  }
  /** Server-side configuration names a person by e-mail; everything else uses the identifier. */
  async isUser(userId: string, email: string) {
    return this.reading(async (client) => {
      const [user] = await this.read(client, "user", [
        { field: "email", value: email },
      ]);
      return user?.data.id === userId;
    });
  }
  async createUser(
    client: PoolClient,
    email: string,
    name: string,
    passwordHash: string,
    role: "participant" | "administrator" = "participant",
    mustChangePassword = true,
  ) {
    const duplicate = await client.query(
      "SELECT 1 FROM vintilha_identity.records WHERE model='user' AND lookup=$1",
      [email.toLowerCase()],
    );
    if (duplicate.rows.length) throw new ApplicationFailure("conflict");
    const userId = randomUUID(),
      tenantId = randomUUID(),
      now = new Date().toISOString();
    await this.put(
      client,
      "user",
      {
        id: userId,
        email: email.toLowerCase(),
        name,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        twoFactorEnabled: false,
      },
      undefined,
      tenantId,
    );
    if (role === "administrator" || !mustChangePassword) {
      // Only the explicit operational identity can choose role/policy at creation.
      const result = await client.query(
        "SELECT current_user = 'vintilha_migrator' AS allowed",
      );
      if (!result.rows[0]?.allowed) throw new ApplicationFailure("forbidden");
      await client.query(
        "INSERT INTO vintilha_identity.access_accounts(user_id,role,must_change_password) VALUES ($1,$2,$3)",
        [userId, role, mustChangePassword],
      );
    } else {
      await client.query(
        "INSERT INTO vintilha_identity.access_accounts(user_id) VALUES ($1)",
        [userId],
      );
    }
    if (role === "participant") {
      await client.query("SELECT set_config('vintilha.tenant_id',$1,true)", [
        tenantId,
      ]);
      await client.query(
        "INSERT INTO vintilha.tenants(id,owner_user_id) VALUES ($1,$2)",
        [tenantId, userId],
      );
    }
    await this.put(client, "account", {
      id: randomUUID(),
      userId,
      providerId: "credential",
      accountId: userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
    return { userId, tenantId: role === "participant" ? tenantId : null };
  }
  /** Dedicated operational caller only. No first-user promotion or default credential. */
  async provision(
    email: string,
    name: string,
    passwordHash: string,
    options: {
      role?: "participant" | "administrator";
      mustChangePassword?: boolean;
    } = {},
  ) {
    if (!z.email().safeParse(email).success)
      throw new ProvisioningFailure(["emailInvalid"]);
    try {
      return await this.transaction(async (client) => {
        const role = await client.query(
          "SELECT current_user = 'vintilha_migrator' AS allowed",
        );
        if (role.rows[0]?.allowed !== true)
          throw new ProvisioningFailure(["operationalIdentity"]);
        if (options.role === "administrator") {
          const existing = await client.query(
            "SELECT 1 FROM vintilha_identity.access_accounts WHERE role='administrator'",
          );
          if (existing.rows.length)
            throw new ProvisioningFailure(["administratorExists"]);
        }
        const result = await this.createUser(
          client,
          email,
          name,
          passwordHash,
          options.role,
          options.mustChangePassword ?? true,
        );
        await this.audit(
          client,
          result.userId,
          result.userId,
          options.role === "administrator"
            ? "administrator.provisioned"
            : "participant.created",
        );
        return result;
      }, true);
    } catch (error) {
      // Also sanitize failures opening the pool or rolling back a broken connection.
      throw provisioningPersistenceFailure(error);
    }
  }
}
