import { Pool } from "pg";
import { z } from "zod";
import { ProvisioningFailure } from "@/modules/access/application/provisioning";
import { validateProvisioningInput } from "./provisioning-input";
import { provisioningFailure } from "./provisioning-diagnostics";
import { hashPassword } from "better-auth/crypto";
import { ConfigurationFailure, databaseConfiguration } from "./runtime-config";
import { encryptionApplication } from "./encryption";
import { readDevelopmentKeyFile } from "@/adapters/crypto/local-key-provider";
import { EncryptedIdentityStore } from "@/adapters/identity/encrypted-store";

/** Dedicated operational entrypoint. Never imported by web/worker composition. */
export async function provisionDevelopmentAccess(
  env: NodeJS.ProcessEnv,
  input: unknown,
  administrator = false,
) {
  if (
    env.NODE_ENV === "production" ||
    env.VINTILHA_SYNTHETIC_DATABASE !== "true"
  )
    throw new ProvisioningFailure(["environmentDisabled"]);
  const user = validateProvisioningInput(input);
  const { connectionString } = databaseConfiguration("migrations", env);
  const result = z
    .object({
      AUTH_INDEX_KEY_PATH: z.string().startsWith("/"),
      INSTALLATION_ID: z.string().uuid(),
    })
    .safeParse(env);
  if (!result.success)
    throw new ConfigurationFailure(
      result.error.issues.map((issue) => String(issue.path[0])),
    );
  const config = result.data;
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  let protectedKeys:
    Awaited<ReturnType<typeof encryptionApplication>>["keys"] | undefined;
  try {
    const { encryption, keys } = await encryptionApplication(env);
    protectedKeys = keys;
    const store = new EncryptedIdentityStore(
      pool,
      encryption,
      await readDevelopmentKeyFile(config.AUTH_INDEX_KEY_PATH),
      config.INSTALLATION_ID,
    );
    return await store.provision(
      user.email,
      user.name,
      await hashPassword(user.password),
      administrator
        ? { role: "administrator", mustChangePassword: false }
        : undefined,
    );
  } catch (error) {
    throw provisioningFailure(error);
  } finally {
    if (protectedKeys && "destroy" in protectedKeys) protectedKeys.destroy();
    if (protectedKeys && "close" in protectedKeys) await protectedKeys.close();
    await pool.end();
  }
}
