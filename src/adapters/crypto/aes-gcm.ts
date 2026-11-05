import { createCipheriv, createDecipheriv } from "node:crypto";
import { ProtectionFailure } from "@/modules/protection/application/encryption";

export function sealBytes(
  key: Uint8Array,
  nonce: Uint8Array,
  aad: Uint8Array,
  plaintext: Uint8Array,
) {
  if (key.length !== 32 || nonce.length !== 12)
    throw new ProtectionFailure("invalid");
  const cipher = createCipheriv("aes-256-gcm", key, nonce, {
    authTagLength: 16,
  });
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { ciphertext, tag: cipher.getAuthTag() };
}
export function openBytes(
  key: Uint8Array,
  nonce: Uint8Array,
  aad: Uint8Array,
  ciphertext: Uint8Array,
  tag: Uint8Array,
) {
  try {
    if (key.length !== 32 || nonce.length !== 12 || tag.length !== 16)
      throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key, nonce, {
      authTagLength: 16,
    });
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    // No plaintext escapes until final() has authenticated it.
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new ProtectionFailure("integrity");
  }
}
export function decode(value: string, length?: number) {
  const bytes = Buffer.from(value, "base64");
  if (
    bytes.toString("base64") !== value ||
    (length !== undefined && bytes.length !== length)
  )
    throw new ProtectionFailure("integrity");
  return bytes;
}
