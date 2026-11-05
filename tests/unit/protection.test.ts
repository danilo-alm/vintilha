import { randomBytes, randomUUID } from "node:crypto";
import { chmod, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KeyManagementServiceClient } from "@google-cloud/kms";
import { RecordEnvelope } from "@/adapters/crypto/envelope";
import { LocalKeyProvider } from "@/adapters/crypto/local-key-provider";
import { GcpKeyProvider } from "@/adapters/crypto/gcp-key-provider";
import { openBytes, sealBytes } from "@/adapters/crypto/aes-gcm";
import { TenantKeys } from "@/adapters/crypto/tenant-keys";
import type {
  DataKeyRegistry,
  KeyProvider,
  StoredDataKey,
} from "@/modules/protection/application/encryption";

const directories: string[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});
async function local() {
  const directory = await mkdtemp(join(tmpdir(), "vintilha-crypto-"));
  directories.push(directory);
  const path = join(directory, "key");
  await writeFile(path, randomBytes(32), { mode: 0o600 });
  return { keys: await LocalKeyProvider.fromFile(path), path, directory };
}
const context = () => ({
  tenantId: randomUUID(),
  entityId: randomUUID(),
  purpose: "account",
  version: 1,
});

describe("record envelope and key boundaries", () => {
  it("matches the AES-256-GCM zero-key/zero-block known vector and authenticates before returning", () => {
    const key = Buffer.alloc(32),
      nonce = Buffer.alloc(12),
      plaintext = Buffer.alloc(16);
    const { ciphertext, tag } = sealBytes(
      key,
      nonce,
      Buffer.alloc(0),
      plaintext,
    );
    expect(ciphertext.toString("hex")).toBe("cea7403d4d606b6e074ec5d3baf39d18");
    expect(tag.toString("hex")).toBe("d0d1c8a799996bf0265b98b5d48ab919");
    expect(openBytes(key, nonce, Buffer.alloc(0), ciphertext, tag)).toEqual(
      plaintext,
    );
    tag[0] = tag[0]! ^ 1;
    expect(() =>
      openBytes(key, nonce, Buffer.alloc(0), ciphertext, tag),
    ).toThrow("Protection integrity");
  });
  it("roundtrips private payload with fresh independent wrapped keys/nonces", async () => {
    const { keys } = await local();
    const service = new RecordEnvelope(keys),
      scope = context();
    const input = Buffer.from(
      '{"nickname":"Conta Sintética Privada","amount":"123.45"}',
    );
    const first = await service.seal(scope, input),
      second = await service.seal(scope, input);
    expect(first).not.toContain("Conta Sintética Privada");
    expect(first).not.toContain("123.45");
    expect(JSON.parse(first).keyId).not.toBe(JSON.parse(second).keyId);
    expect(JSON.parse(first).wrappedKey).not.toEqual(
      JSON.parse(second).wrappedKey,
    );
    expect(await service.open(scope, first)).toEqual(input);
    expect(await service.open(scope, second)).toEqual(input);
    keys.destroy();
  });
  it("binds tenant, entity, purpose, revision and key identity", async () => {
    const { keys } = await local();
    const service = new RecordEnvelope(keys),
      scope = context();
    const serialized = await service.seal(scope, Buffer.from("synthetic"));
    for (const change of [
      { tenantId: randomUUID() },
      { entityId: randomUUID() },
      { purpose: "account-request" },
      { version: 2 },
    ]) {
      await expect(
        service.open({ ...scope, ...change }, serialized),
      ).rejects.toThrow("Protection");
    }
    const envelope = JSON.parse(serialized);
    await expect(
      service.open(scope, JSON.stringify({ ...envelope, keyId: randomUUID() })),
    ).rejects.toThrow("Protection");
    keys.destroy();
  });
  it("rejects modified ciphertext, tags, truncated nonces, unknown formats and noncanonical base64", async () => {
    const { keys } = await local();
    const service = new RecordEnvelope(keys),
      scope = context();
    const envelope = JSON.parse(
      await service.seal(scope, Buffer.from("synthetic")),
    );
    for (const change of [
      { ciphertext: "AAAA" },
      { tag: Buffer.alloc(16).toString("base64") },
      { nonce: "AAAA" },
      { format: 2 },
      { extra: "unexpected" },
      { ciphertext: `${envelope.ciphertext}\n` },
    ]) {
      await expect(
        service.open(scope, JSON.stringify({ ...envelope, ...change })),
      ).rejects.toThrow("Protection integrity");
    }
    await expect(service.open(scope, "not-json")).rejects.toThrow(
      "Protection integrity",
    );
    keys.destroy();
  });
  it("fails closed without keys, sanitizes vendor errors and never downgrades", async () => {
    const provider: KeyProvider = {
      wrap: async () => {
        throw new Error("vendor secret and private request");
      },
      unwrap: async () => {
        throw new Error("vendor secret and private request");
      },
    };
    const failed = new RecordEnvelope(provider);
    await expect(
      failed.seal(context(), Buffer.from("private")),
    ).rejects.toThrow(/^Protection unavailable$/);
    const { keys } = await local();
    const scope = context(),
      serialized = await new RecordEnvelope(keys).seal(
        scope,
        Buffer.from("private"),
      );
    await expect(failed.open(scope, serialized)).rejects.toThrow(
      /^Protection unavailable$/,
    );
    keys.destroy();
    await expect(
      new RecordEnvelope(keys).open(scope, serialized),
    ).rejects.toThrow(/^Protection unavailable$/);
  });
  it("requires a private owned regular key file, rejects symlinks and production", async () => {
    const { keys, path, directory } = await local();
    await chmod(path, 0o644);
    await expect(LocalKeyProvider.fromFile(path)).rejects.toThrow(
      "Protection unavailable",
    );
    await chmod(path, 0o600);
    const link = join(directory, "link");
    await symlink(path, link);
    await expect(LocalKeyProvider.fromFile(link)).rejects.toThrow(
      "Protection unavailable",
    );
    await expect(
      LocalKeyProvider.fromFile(join(directory, "absent")),
    ).rejects.toThrow("Protection unavailable");
    await writeFile(path, Buffer.alloc(31));
    await expect(LocalKeyProvider.fromFile(path)).rejects.toThrow(
      "Protection unavailable",
    );
    vi.stubEnv("NODE_ENV", "production");
    await expect(keys.wrap(randomBytes(32), Buffer.alloc(0))).rejects.toThrow(
      "Protection unavailable",
    );
    await expect(LocalKeyProvider.fromFile(path)).rejects.toThrow(
      "Protection unavailable",
    );
    keys.destroy();
  });
  it("enforces a bounded format and explicit contexts", async () => {
    const { keys } = await local();
    const service = new RecordEnvelope(keys);
    await expect(
      service.seal(context(), Buffer.alloc(1024 * 1024 + 1)),
    ).rejects.toThrow("Protection invalid");
    await expect(
      service.seal({ ...context(), tenantId: "from-client" }, Buffer.alloc(0)),
    ).rejects.toThrow("Protection invalid");
    await expect(service.open(context(), "x".repeat(1500001))).rejects.toThrow(
      "Protection integrity",
    );
    keys.destroy();
  });
  it("translates KMS SDK calls with AAD and version references without any cloud request", async () => {
    const name =
      "projects/synthetic/locations/global/keyRings/synthetic/cryptoKeys/synthetic";
    const bytes = randomBytes(32),
      aad = Buffer.from("synthetic-context");
    const fake = {
      encrypt: vi.fn(async () => [
        {
          name: `${name}/cryptoKeyVersions/1`,
          ciphertext: Buffer.from("wrapped"),
        },
      ]),
      decrypt: vi.fn(async () => [{ plaintext: Buffer.from(bytes) }]),
      close: vi.fn(async () => {}),
    };
    const provider = new GcpKeyProvider(
      name,
      fake as unknown as KeyManagementServiceClient,
    );
    const wrapped = await provider.wrap(bytes, aad);
    expect(fake.encrypt).toHaveBeenCalledWith({
      name,
      plaintext: bytes,
      additionalAuthenticatedData: aad,
    });
    expect(await provider.unwrap(wrapped, aad)).toEqual(bytes);
    expect(fake.decrypt).toHaveBeenCalledWith({
      name,
      ciphertext: Buffer.from("wrapped"),
      additionalAuthenticatedData: aad,
    });
    await expect(
      provider.unwrap(
        { ...wrapped, reference: `${name}-other/cryptoKeyVersions/1` },
        aad,
      ),
    ).rejects.toThrow("Protection unavailable");
    expect(fake.decrypt).toHaveBeenCalledTimes(1);
    fake.encrypt.mockRejectedValueOnce(new Error("secret"));
    await expect(provider.wrap(bytes, aad)).rejects.toThrow(
      /^Protection unavailable$/,
    );
    await provider.close();
  });
});

/** In-memory registry of one tenant's wrapped keys, with the same uniqueness as the table. */
class MemoryKeys implements DataKeyRegistry {
  rows: StoredDataKey[] = [];
  async current(purpose: string) {
    return (
      this.rows
        .filter((row) => row.purpose === purpose)
        .sort((x, y) => y.version - x.version)[0] ?? null
    );
  }
  async find(purpose: string, id: string) {
    return (
      this.rows.find((row) => row.purpose === purpose && row.id === id) ?? null
    );
  }
  async add(key: StoredDataKey) {
    if (
      this.rows.some(
        (row) => row.purpose === key.purpose && row.version === key.version,
      )
    )
      return false;
    this.rows.push(structuredClone(key));
    return true;
  }
}
function counted(provider: KeyProvider) {
  const calls = { wrap: 0, unwrap: 0 };
  const keys: KeyProvider = {
    wrap: (key, aad) => {
      calls.wrap++;
      return provider.wrap(key, aad);
    },
    unwrap: (key, aad) => {
      calls.unwrap++;
      return provider.unwrap(key, aad);
    },
  };
  return { calls, keys };
}
const value = (tenantId: string, version = 1) => ({
  tenantId,
  entityId: randomUUID(),
  purpose: "ledger-entry",
  version,
});

describe("tenant data keys for financial values", () => {
  it("creates one DEK per tenant once and reuses it for every value without KMS calls", async () => {
    const { keys } = await local();
    const { calls, keys: provider } = counted(keys);
    const service = new TenantKeys(provider),
      registry = new MemoryKeys(),
      tenantId = randomUUID();
    const sealed: { scope: ReturnType<typeof value>; envelope: string }[] = [];
    for (let unit = 0; unit < 5; unit++) {
      const cipher = service.cipher(tenantId, registry);
      for (let index = 0; index < 10; index++) {
        const scope = value(tenantId);
        sealed.push({
          scope,
          envelope: await cipher.seal(scope, Buffer.from(`${index}.99`)),
        });
      }
    }
    expect(registry.rows).toHaveLength(1);
    expect(registry.rows[0]).toMatchObject({ purpose: "values", version: 1 });
    expect(calls).toEqual({ wrap: 1, unwrap: 0 });
    const envelopes = sealed.map((item) => JSON.parse(item.envelope));
    expect(new Set(envelopes.map((item) => item.keyId))).toEqual(
      new Set([registry.rows[0]!.id]),
    );
    expect(new Set(envelopes.map((item) => item.nonce)).size).toBe(50);
    expect(Object.keys(envelopes[0]).sort()).toEqual(
      ["algorithm", "ciphertext", "format", "keyId", "nonce", "tag"].sort(),
    );
    expect(sealed[0]!.envelope).not.toContain("0.99");
    // A new process unwraps the DEK once, then serves every record from memory.
    const other = counted(keys);
    const reader = new TenantKeys(other.keys);
    const opened = await Promise.all(
      sealed.map((item) =>
        reader.cipher(tenantId, registry).open(item.scope, item.envelope),
      ),
    );
    expect(Buffer.from(opened[49]!).toString()).toBe("9.99");
    expect(other.calls).toEqual({ wrap: 0, unwrap: 1 });
    keys.destroy();
  });
  it("keeps concurrent first use to a single key version", async () => {
    const { keys } = await local();
    const registry = new MemoryKeys(),
      tenantId = randomUUID();
    const processes = [new TenantKeys(keys), new TenantKeys(keys)];
    const results = await Promise.all(
      processes.map(async (service) => {
        const scope = value(tenantId);
        return {
          scope,
          envelope: await service
            .cipher(tenantId, registry)
            .seal(scope, Buffer.from("1.00")),
        };
      }),
    );
    expect(registry.rows).toHaveLength(1);
    for (const service of processes)
      for (const item of results)
        expect(
          await service
            .cipher(tenantId, registry)
            .open(item.scope, item.envelope),
        ).toEqual(Buffer.from("1.00"));
    keys.destroy();
  });
  it("separates report-file DEKs from financial values and handles bounded PDF bytes", async () => {
    const { keys } = await local();
    const tenantId = randomUUID(),
      registry = new MemoryKeys(),
      scope = { ...value(tenantId), purpose: "report-pdf-v1" };
    const files = new TenantKeys(keys, {
      purpose: "report-files",
      maxPlaintextBytes: 2 * 1024 * 1024,
    });
    const values = new TenantKeys(keys);
    const bytes = Buffer.alloc(1024 * 1024 + 1, 37);
    const sealed = await files.cipher(tenantId, registry).seal(scope, bytes);
    expect(
      Buffer.from(
        await files.cipher(tenantId, registry).open(scope, sealed),
      ).equals(bytes),
    ).toBe(true);
    expect(registry.rows[0]!.purpose).toBe("report-files");
    await expect(
      values.cipher(tenantId, registry).open(scope, sealed),
    ).rejects.toThrow("Protection integrity");
    await expect(
      files
        .cipher(tenantId, registry)
        .seal(scope, Buffer.alloc(2 * 1024 * 1024 + 1)),
    ).rejects.toThrow("Protection invalid");
    await files.rotate(tenantId, registry);
    expect(registry.rows.map((row) => row.purpose)).toEqual([
      "report-files",
      "report-files",
    ]);
    expect(
      Buffer.from(
        await new TenantKeys(keys, {
          purpose: "report-files",
          maxPlaintextBytes: 2 * 1024 * 1024,
        })
          .cipher(tenantId, registry)
          .open(scope, sealed),
      ).equals(bytes),
    ).toBe(true);
    files.clear();
    values.clear();
    keys.destroy();
  });
  it("expires cached DEKs after the TTL and bounds the cache size", async () => {
    const { keys } = await local();
    const { calls, keys: provider } = counted(keys);
    let now = 0;
    const writer = new TenantKeys(keys);
    const registries = new Map<string, MemoryKeys>();
    const sealed: { scope: ReturnType<typeof value>; envelope: string }[] = [];
    for (let index = 0; index < 3; index++) {
      const tenantId = randomUUID(),
        registry = new MemoryKeys(),
        scope = value(tenantId);
      registries.set(tenantId, registry);
      sealed.push({
        scope,
        envelope: await writer
          .cipher(tenantId, registry)
          .seal(scope, Buffer.from("5.00")),
      });
    }
    const reader = new TenantKeys(provider, {
      ttlMs: 1000,
      maxEntries: 2,
      now: () => now,
    });
    const open = (index: number) =>
      reader
        .cipher(
          sealed[index]!.scope.tenantId,
          registries.get(sealed[index]!.scope.tenantId)!,
        )
        .open(sealed[index]!.scope, sealed[index]!.envelope);
    await open(0);
    await open(0);
    expect(calls.unwrap).toBe(1);
    now = 1001;
    await open(0);
    expect(calls.unwrap).toBe(2);
    await open(1);
    await open(2);
    // Capacity 2: the oldest entry (tenant 0) was evicted and must be unwrapped again.
    await open(0);
    expect(calls.unwrap).toBe(5);
    reader.clear();
    await open(2);
    expect(calls.unwrap).toBe(6);
    keys.destroy();
  });
  it("rotates to a new current version while older values stay readable", async () => {
    const { keys } = await local();
    const service = new TenantKeys(keys),
      registry = new MemoryKeys(),
      tenantId = randomUUID();
    const before = value(tenantId);
    const old = await service
      .cipher(tenantId, registry)
      .seal(before, Buffer.from("10.00"));
    const rotated = await service.rotate(tenantId, registry);
    expect(rotated.version).toBe(2);
    expect(registry.rows.map((row) => row.version)).toEqual([1, 2]);
    const after = value(tenantId);
    const fresh = await service
      .cipher(tenantId, registry)
      .seal(after, Buffer.from("20.00"));
    expect(JSON.parse(fresh).keyId).toBe(rotated.id);
    expect(JSON.parse(old).keyId).toBe(registry.rows[0]!.id);
    const reader = new TenantKeys(keys).cipher(tenantId, registry);
    expect(await reader.open(before, old)).toEqual(Buffer.from("10.00"));
    expect(await reader.open(after, fresh)).toEqual(Buffer.from("20.00"));
    await expect(service.rotate("from-client", registry)).rejects.toThrow(
      "Protection invalid",
    );
    keys.destroy();
  });
  it("binds tenant, record, purpose, revision and key; moved values and keys fail", async () => {
    const { keys } = await local();
    const service = new TenantKeys(keys);
    const tenantA = randomUUID(),
      tenantB = randomUUID();
    const registryA = new MemoryKeys(),
      registryB = new MemoryKeys();
    const scope = value(tenantA);
    const serialized = await service
      .cipher(tenantA, registryA)
      .seal(scope, Buffer.from("123.45"));
    await service
      .cipher(tenantB, registryB)
      .seal(value(tenantB), Buffer.from("1.00"));
    const cipherA = service.cipher(tenantA, registryA);
    for (const change of [
      { entityId: randomUUID() },
      { purpose: "card-charge" },
      { version: 2 },
    ])
      await expect(
        cipherA.open({ ...scope, ...change }, serialized),
      ).rejects.toThrow("Protection integrity");
    // Tenant B's cipher refuses tenant A's context and cannot see tenant A's key id.
    const cipherB = service.cipher(tenantB, registryB);
    await expect(cipherB.open(scope, serialized)).rejects.toThrow(
      "Protection invalid",
    );
    await expect(
      cipherB.open({ ...scope, tenantId: tenantB }, serialized),
    ).rejects.toThrow("Protection integrity");
    // Even a wrapped key copied into tenant B's registry does not unwrap under B's binding.
    registryB.rows.push({ ...structuredClone(registryA.rows[0]!) });
    await expect(
      new TenantKeys(keys)
        .cipher(tenantB, registryB)
        .open({ ...scope, tenantId: tenantB }, serialized),
    ).rejects.toThrow(/^Protection unavailable$/);
    const envelope = JSON.parse(serialized);
    for (const change of [
      { keyId: registryB.rows[0]!.id },
      { keyId: randomUUID() },
      { tag: Buffer.alloc(16).toString("base64") },
      { nonce: "AAAA" },
      { format: 1 },
      { wrappedKey: { reference: "local-v1", ciphertext: "AAAA" } },
    ])
      await expect(
        cipherA.open(scope, JSON.stringify({ ...envelope, ...change })),
      ).rejects.toThrow("Protection integrity");
    // Format 1 identity envelopes are not accepted for tenant values.
    const legacy = await new RecordEnvelope(keys).seal(
      scope,
      Buffer.from("1.00"),
    );
    await expect(cipherA.open(scope, legacy)).rejects.toThrow(
      "Protection integrity",
    );
    expect(() => service.cipher("from-client", registryA)).toThrow(
      "Protection invalid",
    );
    await expect(
      cipherA.seal(scope, Buffer.alloc(1024 * 1024 + 1)),
    ).rejects.toThrow("Protection invalid");
    keys.destroy();
  });
  it("fails closed and sanitized when the key provider is unavailable", async () => {
    const provider: KeyProvider = {
      wrap: async () => {
        throw new Error("vendor secret and private request");
      },
      unwrap: async () => {
        throw new Error("vendor secret and private request");
      },
    };
    const registry = new MemoryKeys(),
      tenantId = randomUUID();
    await expect(
      new TenantKeys(provider)
        .cipher(tenantId, registry)
        .seal(value(tenantId), Buffer.from("1.00")),
    ).rejects.toThrow(/^Protection unavailable$/);
    expect(registry.rows).toEqual([]);
    const { keys } = await local();
    const scope = value(tenantId);
    const serialized = await new TenantKeys(keys)
      .cipher(tenantId, registry)
      .seal(scope, Buffer.from("1.00"));
    await expect(
      new TenantKeys(provider)
        .cipher(tenantId, registry)
        .open(scope, serialized),
    ).rejects.toThrow(/^Protection unavailable$/);
    keys.destroy();
  });
});
