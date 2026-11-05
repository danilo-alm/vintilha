import { keyProviderConfiguration } from "./runtime-config";
import { RecordEnvelope } from "@/adapters/crypto/envelope";
import { LocalKeyProvider } from "@/adapters/crypto/local-key-provider";
import { GcpKeyProvider } from "@/adapters/crypto/gcp-key-provider";
import { TenantKeys } from "@/adapters/crypto/tenant-keys";

export async function encryptionApplication(env = process.env) {
  const config = keyProviderConfiguration(env);
  const keys =
    config.provider === "local"
      ? await LocalKeyProvider.fromFile(config.path)
      : new GcpKeyProvider(config.keyName);
  // Identity records keep the per-record envelope; financial values use one cached DEK per tenant.
  return {
    encryption: new RecordEnvelope(keys),
    tenantKeys: new TenantKeys(keys),
    fileKeys: new TenantKeys(keys, {
      purpose: "report-files",
      maxPlaintextBytes: 10 * 1024 * 1024,
    }),
    emailKeys: new TenantKeys(keys, {
      purpose: "email-content",
      maxPlaintextBytes: 256 * 1024,
    }),
    keys,
  };
}
