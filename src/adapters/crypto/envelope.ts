import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ProtectionFailure,
  type EncryptionService,
  type KeyProvider,
  type ProtectionContext,
} from "@/modules/protection/application/encryption";
import { decode, openBytes, sealBytes } from "./aes-gcm";

export const contextSchema = z
  .object({
    tenantId: z.string().uuid(),
    entityId: z.string().uuid(),
    purpose: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
    version: z.number().int().positive().max(2147483647),
  })
  .strict();
const envelopeSchema = z
  .object({
    format: z.literal(1),
    algorithm: z.literal("A256GCM"),
    keyId: z.string().uuid(),
    wrappedKey: z
      .object({
        reference: z.string().min(1).max(2048),
        ciphertext: z.string().min(1).max(16384),
      })
      .strict(),
    nonce: z.string().max(24),
    tag: z.string().max(32),
    ciphertext: z.string().max(1400000),
  })
  .strict();

function binding(
  context: ProtectionContext,
  keyId: string,
  kind: "content" | "key",
  reference?: string,
) {
  const parsed = contextSchema.safeParse(context);
  if (!parsed.success) throw new ProtectionFailure("invalid");
  return Buffer.from(
    JSON.stringify([
      "vintilha",
      1,
      "A256GCM",
      kind,
      context.tenantId,
      context.entityId,
      context.purpose,
      context.version,
      keyId,
      ...(kind === "content" ? [reference ?? ""] : []),
    ]),
  );
}

/** Format 1, used only for installation-scoped identity records: fresh DEK per record revision,
 *  no key reuse/cache. Tenant financial values use the per-tenant DEKs of `TenantKeys` (format 2). */
export class RecordEnvelope implements EncryptionService {
  constructor(private readonly keys: KeyProvider) {}
  async seal(context: ProtectionContext, plaintext: Uint8Array) {
    if (plaintext.byteLength > 1024 * 1024)
      throw new ProtectionFailure("invalid");
    const keyId = randomUUID();
    const keyAad = binding(context, keyId, "key");
    const key = randomBytes(32);
    try {
      const wrappedKey = await this.keys.wrap(key, keyAad);
      const nonce = randomBytes(12);
      const { ciphertext, tag } = sealBytes(
        key,
        nonce,
        binding(context, keyId, "content", wrappedKey.reference),
        plaintext,
      );
      const envelope = {
        format: 1,
        algorithm: "A256GCM",
        keyId,
        wrappedKey,
        nonce: nonce.toString("base64"),
        tag: tag.toString("base64"),
        ciphertext: ciphertext.toString("base64"),
      };
      if (!envelopeSchema.safeParse(envelope).success)
        throw new ProtectionFailure("unavailable");
      return JSON.stringify(envelope);
    } catch {
      throw new ProtectionFailure("unavailable");
    } finally {
      key.fill(0);
    }
  }
  async open(context: ProtectionContext, serialized: string) {
    binding(context, "", "content");
    let envelope: z.infer<typeof envelopeSchema>;
    try {
      if (serialized.length > 1500000) throw new Error();
      envelope = envelopeSchema.parse(JSON.parse(serialized));
    } catch {
      throw new ProtectionFailure("integrity");
    }
    let key: Uint8Array;
    try {
      key = await this.keys.unwrap(
        envelope.wrappedKey,
        binding(context, envelope.keyId, "key"),
      );
    } catch {
      // Key access failure must never look like an empty account or a local fallback.
      throw new ProtectionFailure("unavailable");
    }
    try {
      return openBytes(
        key,
        decode(envelope.nonce, 12),
        binding(
          context,
          envelope.keyId,
          "content",
          envelope.wrappedKey.reference,
        ),
        decode(envelope.ciphertext),
        decode(envelope.tag, 16),
      );
    } finally {
      key.fill(0);
    }
  }
}
