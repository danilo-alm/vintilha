/** Callers must authorize access before constructing this context. AAD is not authorization. */
export interface ProtectionContext {
  tenantId: string;
  entityId: string;
  purpose: string;
  version: number;
}
export interface WrappedKey {
  reference: string;
  ciphertext: string;
}
export interface KeyProvider {
  wrap(key: Uint8Array, aad: Uint8Array): Promise<WrappedKey>;
  unwrap(key: WrappedKey, aad: Uint8Array): Promise<Uint8Array>;
}
export interface EncryptionService {
  seal(context: ProtectionContext, plaintext: Uint8Array): Promise<string>;
  open(context: ProtectionContext, envelope: string): Promise<Uint8Array>;
}

/** One tenant data key (DEK) as persisted: only its KEK-wrapped form, never the plaintext. */
export interface StoredDataKey {
  id: string;
  /** Key purpose (for example "values"); not the per-collection AAD purpose. */
  purpose: string;
  version: number;
  wrappedKey: WrappedKey;
}
/**
 * Registry of the wrapped DEKs of exactly one tenant. Implementations run inside a unit of work
 * that has already authorized the actor and scoped storage to that tenant.
 */
export interface DataKeyRegistry {
  /** Newest version for the purpose, or null when the tenant has none yet. */
  current(purpose: string): Promise<StoredDataKey | null>;
  find(purpose: string, id: string): Promise<StoredDataKey | null>;
  /** Inserts unless (purpose, version) already exists; returns whether this call inserted it. */
  add(key: StoredDataKey): Promise<boolean>;
}
/**
 * Tenant data keys for financial values: one DEK per tenant, purpose and version (D-30), unwrapped
 * at most once per process and cache window. `cipher` returns a service bound to one tenant and
 * one unit of work; `rotate` makes a new version current while older ones stay readable.
 */
export interface TenantKeyService {
  cipher(tenantId: string, registry: DataKeyRegistry): EncryptionService;
  rotate(
    tenantId: string,
    registry: DataKeyRegistry,
  ): Promise<{ id: string; version: number }>;
}

export class ProtectionFailure extends Error {
  constructor(readonly code: "invalid" | "integrity" | "unavailable") {
    super(`Protection ${code}`);
    this.name = "ProtectionFailure";
  }
}
