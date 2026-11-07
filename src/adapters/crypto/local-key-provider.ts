import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import {
  ProtectionFailure,
  type KeyProvider,
  type WrappedKey,
} from "@/modules/protection/application/encryption";
import { decode, openBytes, sealBytes } from "./aes-gcm";
import { privateRuntimeAllowed } from "@/bootstrap/private-runtime";

/** Synthetic development/homologation only. A key must be explicitly generated outside the repo. */
export class LocalKeyProvider implements KeyProvider {
  private constructor(private readonly kek: Buffer) {}
  static async fromFile(path: string) {
    return new LocalKeyProvider(await readDevelopmentKeyFile(path));
  }
  async wrap(key: Uint8Array, aad: Uint8Array) {
    if (
      !privateRuntimeAllowed(process.env) ||
      this.kek.every((byte) => byte === 0)
    )
      throw new ProtectionFailure("unavailable");
    const nonce = randomBytes(12);
    const { ciphertext, tag } = sealBytes(this.kek, nonce, aad, key);
    return {
      reference: "local-v1",
      ciphertext: Buffer.concat([nonce, tag, ciphertext]).toString("base64"),
    };
  }
  async unwrap(key: WrappedKey, aad: Uint8Array) {
    if (
      !privateRuntimeAllowed(process.env) ||
      key.reference !== "local-v1" ||
      this.kek.every((byte) => byte === 0)
    )
      throw new ProtectionFailure("unavailable");
    const bytes = decode(key.ciphertext, 60);
    return openBytes(
      this.kek,
      bytes.subarray(0, 12),
      aad,
      bytes.subarray(28),
      bytes.subarray(12, 28),
    );
  }
  destroy() {
    this.kek.fill(0);
  }
}

export async function readDevelopmentKeyFile(path: string) {
  if (!privateRuntimeAllowed(process.env) || !path.startsWith("/"))
    throw new ProtectionFailure("unavailable");
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await file.stat();
      if (
        !stat.isFile() ||
        stat.size !== 32 ||
        (stat.mode & 0o077) !== 0 ||
        (process.getuid && stat.uid !== process.getuid())
      )
        throw new Error();
      return await file.readFile();
    } finally {
      await file.close();
    }
  } catch {
    throw new ProtectionFailure("unavailable");
  }
}
