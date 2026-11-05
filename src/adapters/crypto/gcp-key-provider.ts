import { KeyManagementServiceClient } from "@google-cloud/kms";
import {
  ProtectionFailure,
  type KeyProvider,
  type WrappedKey,
} from "@/modules/protection/application/encryption";
import { decode } from "./aes-gcm";

/** Uses ADC. Constructing this adapter never provisions a cloud resource. */
export class GcpKeyProvider implements KeyProvider {
  constructor(
    private readonly keyName: string,
    private readonly client = new KeyManagementServiceClient(),
  ) {
    if (
      !/^projects\/[^/\s<>]+\/locations\/[^/\s<>]+\/keyRings\/[^/\s<>]+\/cryptoKeys\/[^/\s<>]+$/u.test(
        keyName,
      )
    )
      throw new ProtectionFailure("invalid");
  }
  async wrap(key: Uint8Array, aad: Uint8Array) {
    try {
      const [result] = await this.client.encrypt({
        name: this.keyName,
        plaintext: key,
        additionalAuthenticatedData: aad,
      });
      if (
        !result.name?.startsWith(`${this.keyName}/cryptoKeyVersions/`) ||
        !result.ciphertext
      )
        throw new Error();
      const ciphertext =
        typeof result.ciphertext === "string"
          ? result.ciphertext
          : Buffer.from(result.ciphertext).toString("base64");
      decode(ciphertext);
      return { reference: result.name, ciphertext };
    } catch {
      throw new ProtectionFailure("unavailable");
    }
  }
  async unwrap(key: WrappedKey, aad: Uint8Array) {
    try {
      const version = key.reference.slice(this.keyName.length);
      if (
        !key.reference.startsWith(this.keyName) ||
        !/^\/cryptoKeyVersions\/[1-9]\d*$/u.test(version)
      )
        throw new Error();
      const [result] = await this.client.decrypt({
        name: this.keyName,
        ciphertext: decode(key.ciphertext),
        additionalAuthenticatedData: aad,
      });
      const plaintext =
        typeof result.plaintext === "string"
          ? decode(result.plaintext, 32)
          : Buffer.from(result.plaintext ?? []);
      if (plaintext.length !== 32) throw new Error();
      return plaintext;
    } catch {
      throw new ProtectionFailure("unavailable");
    }
  }
  close() {
    return this.client.close();
  }
}
