import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { createAdapterFactory, type CustomAdapter } from "better-auth/adapters";
import { twoFactor } from "better-auth/plugins";
import type { EncryptedIdentityStore, IdentityData } from "./encrypted-store";

type Predicate = Parameters<CustomAdapter["update"]>[0]["where"][number];
function matches(data: IdentityData, where: readonly Predicate[] = []) {
  const result = (item: Predicate) => {
    let left = data[item.field],
      right: unknown = item.value;
    if (
      item.mode === "insensitive" &&
      typeof left === "string" &&
      typeof right === "string"
    ) {
      left = left.toLowerCase();
      right = right.toLowerCase();
    }
    switch (item.operator) {
      case "eq":
        return left === right;
      case "ne":
        return left !== right;
      case "in":
        return Array.isArray(right) && right.includes(left);
      case "not_in":
        return Array.isArray(right) && !right.includes(left);
      case "lt":
        return (left as string) < (right as string);
      case "lte":
        return (left as string) <= (right as string);
      case "gt":
        return (left as string) > (right as string);
      case "gte":
        return (left as string) >= (right as string);
      case "contains":
        return (
          typeof left === "string" &&
          typeof right === "string" &&
          left.includes(right)
        );
      case "starts_with":
        return (
          typeof left === "string" &&
          typeof right === "string" &&
          left.startsWith(right)
        );
      case "ends_with":
        return (
          typeof left === "string" &&
          typeof right === "string" &&
          left.endsWith(right)
        );
      default:
        throw new Error("Unsupported identity predicate");
    }
  };
  // AND binds more tightly than OR, matching adapter query semantics.
  const groups: boolean[] = [];
  let group = true;
  for (const [index, item] of where.entries()) {
    if (index > 0 && item.connector === "OR") {
      groups.push(group);
      group = true;
    }
    group = group && result(item);
  }
  return [...groups, group].some(Boolean);
}
export function identityAdapter(store: EncryptedIdentityStore) {
  return createAdapterFactory({
    config: {
      adapterId: "vintilha-encrypted-identity",
      supportsDates: false,
      supportsBooleans: true,
      supportsJSON: true,
      supportsUUIDs: true,
      debugLogs: false,
      transaction: false,
    },
    adapter: () => {
      const selected = async (
        client: Parameters<
          Parameters<EncryptedIdentityStore["transaction"]>[0]
        >[0],
        model: string,
        where: readonly Predicate[] = [],
      ) =>
        (await store.read(client, model, where)).filter(({ data }) =>
          matches(data, where),
        );
      const adapter: CustomAdapter = {
        async create({ model, data }) {
          return store.transaction(
            async (client) =>
              (await store.put(client, model, data)) as typeof data,
          );
        },
        async findOne<T>({
          model,
          where,
          join,
        }: Parameters<CustomAdapter["findOne"]>[0]) {
          if (join) throw new Error("Identity joins disabled");
          return store.transaction(
            async (client) =>
              ((await selected(client, model, where))[0]?.data as T) ?? null,
          );
        },
        async findMany<T>({
          model,
          where,
          limit,
          offset,
          sortBy,
          join,
        }: Parameters<CustomAdapter["findMany"]>[0]) {
          if (join) throw new Error("Identity joins disabled");
          return store.transaction(async (client) => {
            const rows = (await selected(client, model, where)).map(
              ({ data }) => data,
            );
            if (sortBy)
              rows.sort(
                (a, b) =>
                  String(a[sortBy.field]).localeCompare(
                    String(b[sortBy.field]),
                  ) * (sortBy.direction === "desc" ? -1 : 1),
              );
            return rows.slice(offset ?? 0, (offset ?? 0) + limit) as T[];
          });
        },
        async update<T>({
          model,
          where,
          update,
        }: Parameters<CustomAdapter["update"]>[0]) {
          return store.transaction(async (client) => {
            const [item] = await selected(client, model, where);
            return item
              ? ((await store.put(
                  client,
                  model,
                  { ...item.data, ...(update as IdentityData) },
                  item.row,
                )) as T)
              : null;
          });
        },
        async updateMany({ model, where, update }) {
          return store.transaction(async (client) => {
            const items = await selected(client, model, where);
            for (const item of items)
              await store.put(
                client,
                model,
                { ...item.data, ...update },
                item.row,
              );
            return items.length;
          });
        },
        async delete({ model, where }) {
          await store.transaction(async (client) => {
            const [item] = await selected(client, model, where);
            if (item) await store.remove(client, model, item.row.id);
          });
        },
        async deleteMany({ model, where }) {
          return store.transaction(async (client) => {
            const items = await selected(client, model, where);
            for (const item of items)
              await store.remove(client, model, item.row.id);
            return items.length;
          });
        },
        async count({ model, where }) {
          return store.transaction(
            async (client) => (await selected(client, model, where)).length,
          );
        },
        async consumeOne<T>({
          model,
          where,
        }: Parameters<NonNullable<CustomAdapter["consumeOne"]>>[0]) {
          return store.transaction(async (client) => {
            const [item] = await selected(client, model, where);
            if (!item) return null;
            await store.remove(client, model, item.row.id);
            return item.data as T;
          });
        },
        async incrementOne<T>({
          model,
          where,
          increment,
          set,
        }: Parameters<NonNullable<CustomAdapter["incrementOne"]>>[0]) {
          return store.transaction(async (client) => {
            const [item] = await selected(client, model, where);
            if (!item) return null;
            const data = { ...item.data, ...set };
            for (const [field, delta] of Object.entries(increment)) {
              if (typeof data[field] !== "number")
                throw new Error("Invalid identity counter");
              data[field] += delta;
            }
            return (await store.put(client, model, data, item.row)) as T;
          });
        },
      };
      return adapter;
    },
  });
}
export function createIdentityAuth(
  store: EncryptedIdentityStore,
  options: { origin: string; secret: string },
) {
  if (
    new URL(options.origin).origin !== options.origin ||
    options.secret.length < 32
  )
    throw new Error("Identity configuration unavailable");
  return betterAuth({
    appName: "Vintilha",
    baseURL: options.origin,
    secret: options.secret,
    database: identityAdapter(store),
    emailAndPassword: { enabled: true, disableSignUp: true },
    // Every caller goes through the application's own limits, which know the account; the SDK's
    // would share one counter among everyone when no address is trusted.
    rateLimit: { enabled: false },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        // Mutate only Better Auth's per-request context. Its after-hooks retain
        // the original context reference when creating MFA verification records.
        Object.assign(context.context, { vintilhaAuthStartedAt: Date.now() });
      }),
    },
    verification: {
      additionalFields: {
        authorizationStartedAt: {
          type: "number",
          required: false,
          input: false,
          returned: false,
        },
      },
    },
    databaseHooks: {
      verification: {
        create: {
          before: async (verification, context) => ({
            data: {
              ...verification,
              authorizationStartedAt: Number(
                (
                  context?.context as
                    { vintilhaAuthStartedAt?: number } | undefined
                )?.vintilhaAuthStartedAt ?? 0,
              ),
            },
          }),
        },
      },
      session: {
        create: {
          before: async (session, context) => ({
            data: {
              ...session,
              authorizationStartedAt: Number(
                (
                  context?.context as
                    { vintilhaAuthStartedAt?: number } | undefined
                )?.vintilhaAuthStartedAt ?? 0,
              ),
            },
          }),
        },
      },
    },
    session: {
      cookieCache: { enabled: false },
      storeSessionInDatabase: true,
      additionalFields: {
        authorizationStartedAt: {
          type: "number",
          required: false,
          input: false,
          returned: false,
        },
      },
    },
    advanced: { database: { generateId: () => randomUUID(), joins: false } },
    plugins: [
      twoFactor({
        issuer: "Vintilha",
        backupCodeOptions: { storeBackupCodes: "encrypted" },
      }),
    ],
    logger: { disabled: true },
  });
}
export type IdentityAuth = ReturnType<typeof createIdentityAuth>;
