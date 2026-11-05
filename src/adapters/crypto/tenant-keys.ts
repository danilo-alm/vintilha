import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ProtectionFailure,
  type DataKeyRegistry,
  type EncryptionService,
  type KeyProvider,
  type ProtectionContext,
  type StoredDataKey,
  type TenantKeyService,
} from "@/modules/protection/application/encryption";
import { decode, openBytes, sealBytes } from "./aes-gcm";
import { contextSchema } from "./envelope";

/** Financial values (D-36). Report files use a separate instance/purpose (D-30). */
export const VALUE_KEY_PURPOSE = "values";
/** Plaintext DEKs stay in process memory for at most this long after being unwrapped. */
export const KEY_CACHE_TTL_MS = 5 * 60 * 1000;
/** Upper bound on cached DEKs (tenants x versions) per process; the oldest entry is evicted first. */
export const KEY_CACHE_MAX_ENTRIES = 1000;

const uuid = z.string().uuid();
/**
 * Format 2: the envelope only references the tenant DEK (`keyId`); it never carries a wrapped key.
 * A random 96-bit nonce per seal keeps the collision probability acceptable up to 2^32 seals per
 * key (NIST SP 800-38D); a personal tenant stays far below that, and `rotate` starts a new key.
 */
const envelopeSchema = z
  .object({
    format: z.literal(2),
    algorithm: z.literal("A256GCM"),
    keyId: z.string().uuid(),
    nonce: z.string().max(24),
    tag: z.string().max(32),
    ciphertext: z.string().max(14000000),
  })
  .strict();
type KeyIdentity = Pick<StoredDataKey, "id" | "purpose" | "version">;
interface CachedKey extends KeyIdentity {
  key: Buffer;
  expires: number;
  retired: boolean;
}
export interface TenantKeyOptions {
  purpose: "values" | "report-files" | "email-content";
  maxPlaintextBytes: number;
  ttlMs: number;
  maxEntries: number;
  now: () => number;
}

/** AAD of the KMS wrap: a wrapped DEK cannot be moved to another tenant, purpose or version. */
function keyBinding(tenantId: string, key: KeyIdentity) {
  return Buffer.from(
    JSON.stringify([
      "vintilha",
      2,
      "A256GCM",
      "tenant-key",
      tenantId,
      key.purpose,
      key.version,
      key.id,
    ]),
  );
}
/** AAD of each value: binds tenant, record, collection purpose, record revision and the DEK. */
function contentBinding(context: ProtectionContext, key: KeyIdentity) {
  return Buffer.from(
    JSON.stringify([
      "vintilha",
      2,
      "A256GCM",
      "value",
      context.tenantId,
      context.entityId,
      context.purpose,
      context.version,
      key.id,
      key.purpose,
      key.version,
    ]),
  );
}

/**
 * One DEK per tenant, purpose and version (D-30). The current version seals new values; older
 * versions stay readable. A plaintext DEK is unwrapped by the KeyProvider (KMS in production) at
 * most once per process and cache window; cache hits make no KeyProvider or database call.
 * Share one instance per process so every repository uses the same cache.
 */
export class TenantKeys implements TenantKeyService {
  private readonly cache = new Map<string, CachedKey>();
  private readonly loading = new Map<string, Promise<CachedKey>>();
  private readonly options: TenantKeyOptions;
  constructor(
    private readonly keys: KeyProvider,
    options: Partial<TenantKeyOptions> = {},
  ) {
    this.options = {
      purpose: VALUE_KEY_PURPOSE,
      maxPlaintextBytes: 1024 * 1024,
      ttlMs: KEY_CACHE_TTL_MS,
      maxEntries: KEY_CACHE_MAX_ENTRIES,
      now: () => Date.now(),
      ...options,
    };
  }

  /** Incident response: drops and zero-fills every cached DEK. */
  clear() {
    for (const name of [...this.cache.keys()]) this.evict(name);
  }
  private evict(name: string) {
    const entry = this.cache.get(name);
    if (!entry) return;
    this.cache.delete(name);
    entry.retired = true;
    // Best effort: the runtime may still hold copies; no perfect erasure is promised.
    entry.key.fill(0);
  }
  private cached(tenantId: string, keyId: string) {
    const name = `${tenantId}:${keyId}`;
    const entry = this.cache.get(name);
    if (entry && entry.expires <= this.options.now()) this.evict(name);
    else return entry;
  }
  private remember(tenantId: string, stored: KeyIdentity, key: Buffer) {
    const now = this.options.now();
    for (const [name, entry] of this.cache)
      if (entry.expires <= now) this.evict(name);
    const name = `${tenantId}:${stored.id}`;
    this.evict(name);
    while (this.cache.size >= this.options.maxEntries)
      this.evict(this.cache.keys().next().value!);
    const entry: CachedKey = {
      id: stored.id,
      purpose: stored.purpose,
      version: stored.version,
      key,
      expires: now + this.options.ttlMs,
      retired: false,
    };
    this.cache.set(name, entry);
    return entry;
  }
  /** Concurrent misses for the same key share a single unwrap. */
  private async unwrap(tenantId: string, stored: StoredDataKey) {
    const hit = this.cached(tenantId, stored.id);
    if (hit) return hit;
    const name = `${tenantId}:${stored.id}`;
    let pending = this.loading.get(name);
    if (!pending) {
      pending = (async () => {
        let key: Uint8Array;
        try {
          key = await this.keys.unwrap(
            stored.wrappedKey,
            keyBinding(tenantId, stored),
          );
        } catch {
          // Key access failure must never look like an empty account or a local fallback.
          throw new ProtectionFailure("unavailable");
        }
        const copy = Buffer.from(key);
        key.fill(0);
        if (copy.length !== 32) throw new ProtectionFailure("unavailable");
        return this.remember(tenantId, stored, copy);
      })().finally(() => this.loading.delete(name));
      this.loading.set(name, pending);
    }
    return pending;
  }
  /** `apply` is synchronous, so an entry cannot be evicted between the retired check and its use. */
  private async withKey<T>(
    load: () => Promise<CachedKey>,
    apply: (entry: CachedKey) => T,
  ) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const entry = await load();
      if (!entry.retired) return apply(entry);
    }
    throw new ProtectionFailure("unavailable");
  }
  private async create(
    tenantId: string,
    registry: DataKeyRegistry,
    version: number,
  ): Promise<StoredDataKey> {
    const draft = { id: randomUUID(), purpose: this.options.purpose, version };
    const key = randomBytes(32);
    let kept = false;
    try {
      let stored: StoredDataKey;
      try {
        stored = {
          ...draft,
          wrappedKey: await this.keys.wrap(key, keyBinding(tenantId, draft)),
        };
      } catch {
        throw new ProtectionFailure("unavailable");
      }
      if (await registry.add(stored)) {
        // The fresh DEK is cached directly: no unwrap is needed for the creating process.
        this.remember(tenantId, stored, key);
        kept = true;
        return stored;
      }
      // Another unit of work created this version first: use the committed winner.
      const winner = await registry.current(this.options.purpose);
      if (!winner) throw new ProtectionFailure("unavailable");
      return winner;
    } finally {
      if (!kept) key.fill(0);
    }
  }
  private async current(tenantId: string, registry: DataKeyRegistry) {
    return (
      (await registry.current(this.options.purpose)) ??
      this.create(tenantId, registry, 1)
    );
  }

  async rotate(tenantId: string, registry: DataKeyRegistry) {
    if (!uuid.safeParse(tenantId).success)
      throw new ProtectionFailure("invalid");
    const existing = await registry.current(this.options.purpose);
    const created = await this.create(
      tenantId,
      registry,
      (existing?.version ?? 0) + 1,
    );
    return { id: created.id, version: created.version };
  }

  /**
   * Bound to one tenant and one unit of work: the current key is looked up at most once (only when
   * sealing) and each referenced key row at most once; values are then sealed/opened locally.
   */
  cipher(tenantId: string, registry: DataKeyRegistry): EncryptionService {
    if (!uuid.safeParse(tenantId).success)
      throw new ProtectionFailure("invalid");
    let current: Promise<StoredDataKey> | undefined;
    const rows = new Map<string, Promise<StoredDataKey | null>>();
    const bound = (context: ProtectionContext) => {
      if (
        !contextSchema.safeParse(context).success ||
        context.tenantId !== tenantId
      )
        throw new ProtectionFailure("invalid");
    };
    return {
      seal: async (context, plaintext) => {
        bound(context);
        if (plaintext.byteLength > this.options.maxPlaintextBytes)
          throw new ProtectionFailure("invalid");
        current ??= this.current(tenantId, registry);
        return this.withKey(
          async () => this.unwrap(tenantId, await current!),
          (entry) => {
            const nonce = randomBytes(12);
            const { ciphertext, tag } = sealBytes(
              entry.key,
              nonce,
              contentBinding(context, entry),
              plaintext,
            );
            return JSON.stringify({
              format: 2,
              algorithm: "A256GCM",
              keyId: entry.id,
              nonce: nonce.toString("base64"),
              tag: tag.toString("base64"),
              ciphertext: ciphertext.toString("base64"),
            });
          },
        );
      },
      open: async (context, serialized) => {
        bound(context);
        let envelope: z.infer<typeof envelopeSchema>;
        try {
          if (
            serialized.length >
            Math.ceil(this.options.maxPlaintextBytes / 3) * 4 + 2048
          )
            throw new Error();
          envelope = envelopeSchema.parse(JSON.parse(serialized));
        } catch {
          throw new ProtectionFailure("integrity");
        }
        const nonce = decode(envelope.nonce, 12),
          tag = decode(envelope.tag, 16),
          ciphertext = decode(envelope.ciphertext);
        return this.withKey(
          async () => {
            const hit = this.cached(tenantId, envelope.keyId);
            if (hit) return hit;
            let row = rows.get(envelope.keyId);
            if (!row) {
              row = registry.find(this.options.purpose, envelope.keyId);
              rows.set(envelope.keyId, row);
            }
            const stored = await row;
            // A key of another tenant or purpose is invisible here: the value was moved or forged.
            if (!stored) throw new ProtectionFailure("integrity");
            return this.unwrap(tenantId, stored);
          },
          (entry) =>
            openBytes(
              entry.key,
              nonce,
              contentBinding(context, entry),
              ciphertext,
              tag,
            ),
        );
      },
    };
  }
}
