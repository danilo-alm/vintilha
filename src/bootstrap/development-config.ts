import { randomBytes, randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { isIP } from "node:net";
import { parseEnv } from "node:util";
import { z } from "zod";

const publicSchema = z.object({
  APP_URL: z.url().refine((value) => new URL(value).origin === value),
  WEB_BIND_ADDRESS: z
    .string()
    .refine(
      (value) =>
        isIP(value) === 4 ||
        (value.startsWith("[") &&
          value.endsWith("]") &&
          isIP(value.slice(1, -1)) === 6),
    ),
  WEB_PORT: z.coerce.number().int().min(1024).max(65535),
  DEV_POSTGRES_HOST: z.string().regex(/^[a-zA-Z0-9.-]+$/),
  DEV_POSTGRES_PORT: z.coerce.number().int().min(1).max(65535),
  DEV_POSTGRES_DB: z.string().regex(/^[a-z][a-z0-9_]{2,62}$/),
  DEV_OBJECT_STORAGE_ENDPOINT: z.url(),
  DEV_OBJECT_STORAGE_REGION: z.string().regex(/^[a-z0-9-]+$/),
  DEV_OBJECT_STORAGE_BUCKET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
});
export type DevelopmentPublicConfig = z.infer<typeof publicSchema>;
export function developmentPublicConfig(
  env: Record<string, string | undefined>,
) {
  return publicSchema.parse(env);
}
const requiredFiles = [
  "manifest.json",
  "web.env",
  "database-bootstrap.env",
  "migrations.env",
  "provision.env",
  "storage.env",
  "garage.env",
  "postgres-password",
  "kek.bin",
  "identity-index.bin",
];
function envFile(values: Record<string, string | number>) {
  // Values come only from validated public configuration or CSPRNG-generated hex.
  if (Object.values(values).some((value) => /[\r\n]/u.test(String(value))))
    throw new Error("Invalid development configuration");
  return (
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n"
  );
}
function databaseUrl(
  config: DevelopmentPublicConfig,
  role: string,
  password: string,
) {
  const url = new URL(
    `postgresql://${config.DEV_POSTGRES_HOST}:${config.DEV_POSTGRES_PORT}/${config.DEV_POSTGRES_DB}`,
  );
  url.username = role;
  url.password = password;
  return url.toString();
}
async function verifyBundle(directory: string) {
  for (const file of requiredFiles) {
    const stat = await lstat(join(directory, file));
    if (
      !stat.isFile() ||
      (stat.mode & 0o077) !== 0 ||
      (process.getuid && stat.uid !== process.getuid())
    )
      throw new Error("Development configuration must be privately owned");
  }
  for (const file of ["kek.bin", "identity-index.bin"])
    if ((await readFile(join(directory, file))).length !== 32)
      throw new Error("Invalid development key file");
  const manifest = JSON.parse(
    await readFile(join(directory, "manifest.json"), "utf8"),
  );
  if (
    manifest.format !== 1 ||
    !z.string().uuid().safeParse(manifest.installationId).success
  )
    throw new Error("Invalid development configuration manifest");
}

/** Upgrade old bundles from their existing worker password. Never rotate keys or runtime DSNs. */
async function prepareWorkerConfig(directory: string) {
  const path = join(directory, "worker.env");
  try {
    const stat = await lstat(path);
    if (
      !stat.isFile() ||
      (stat.mode & 0o077) !== 0 ||
      (process.getuid && stat.uid !== process.getuid())
    )
      throw new Error("Development configuration must be privately owned");
    return;
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ))
      throw error;
  }
  const web = parseEnv(await readFile(join(directory, "web.env"), "utf8"));
  const bootstrap = parseEnv(
    await readFile(join(directory, "database-bootstrap.env"), "utf8"),
  );
  const password = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(bootstrap.DEVELOPMENT_WORKER_PASSWORD);
  const url = new URL(web.DATABASE_URL!);
  url.username = "vintilha_worker";
  url.password = password;
  const values: Record<string, string> = {
    DATABASE_WORKER_URL: url.toString(),
    VINTILHA_APP_ENABLED: "true",
  };
  for (const name of [
    "ENCRYPTION_KEY_PROVIDER",
    "LOCAL_KEK_PATH",
    "OBJECT_STORAGE_ENDPOINT",
    "OBJECT_STORAGE_REGION",
    "OBJECT_STORAGE_BUCKET",
    "OBJECT_STORAGE_ACCESS_KEY_ID",
    "OBJECT_STORAGE_SECRET_ACCESS_KEY",
    "OBJECT_STORAGE_FORCE_PATH_STYLE",
  ])
    if (web[name] !== undefined) values[name] = web[name]!;
  try {
    await writeFile(path, envFile(values), { mode: 0o600, flag: "wx" });
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "EEXIST"
    ))
      throw error;
    await prepareWorkerConfig(directory);
  }
}

/** Idempotent local-only setup. Never overwrites credentials or regenerates missing keys. */
export async function prepareDevelopmentConfig(
  directory: string,
  config: DevelopmentPublicConfig,
  hasPersistentVolumes: boolean,
) {
  if (process.env.NODE_ENV === "production")
    throw new Error("Development configuration disabled in production");
  const target = resolve(directory);
  try {
    const stat = await lstat(target);
    if (!stat.isDirectory() || (stat.mode & 0o077) !== 0)
      throw new Error("Development directory must be private");
    await verifyBundle(target);
    await prepareWorkerConfig(target);
    return { directory: target, created: false };
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ))
      throw error;
    // A partial bundle is not an invitation to replace keys for existing ciphertext.
    try {
      await lstat(target);
      throw new Error(
        "Development files are missing; restore the original configuration",
      );
    } catch (missing) {
      if (!(
        missing &&
        typeof missing === "object" &&
        "code" in missing &&
        missing.code === "ENOENT"
      ))
        throw missing;
    }
  }
  if (hasPersistentVolumes)
    throw new Error(
      "Persistent volumes exist without configuration; restore credentials and keys before starting",
    );
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const staging = await mkdtemp(join(dirname(target), "development-init-"));
  try {
    const admin = randomBytes(32).toString("hex"),
      web = randomBytes(32).toString("hex"),
      migrator = randomBytes(32).toString("hex"),
      worker = randomBytes(32).toString("hex");
    const storageId = `GK${randomBytes(16).toString("hex")}`,
      storageSecret = randomBytes(32).toString("hex");
    const installationId = randomUUID();
    const manifest = {
      format: 1,
      installationId,
      databaseName: config.DEV_POSTGRES_DB,
    };
    const storage = {
      OBJECT_STORAGE_ENDPOINT: config.DEV_OBJECT_STORAGE_ENDPOINT,
      OBJECT_STORAGE_REGION: config.DEV_OBJECT_STORAGE_REGION,
      OBJECT_STORAGE_BUCKET: config.DEV_OBJECT_STORAGE_BUCKET,
      OBJECT_STORAGE_ACCESS_KEY_ID: storageId,
      OBJECT_STORAGE_SECRET_ACCESS_KEY: storageSecret,
      OBJECT_STORAGE_FORCE_PATH_STYLE: "true",
    };
    const keys = {
      ENCRYPTION_KEY_PROVIDER: "local",
      LOCAL_KEK_PATH: "/run/vintilha-keys/kek.bin",
      AUTH_INDEX_KEY_PATH: "/run/vintilha-keys/identity-index.bin",
      INSTALLATION_ID: installationId,
    };
    const files: Record<string, string | Uint8Array> = {
      "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
      "postgres-password": admin,
      "kek.bin": randomBytes(32),
      "identity-index.bin": randomBytes(32),
      "web.env": envFile({
        DATABASE_URL: databaseUrl(config, "vintilha_web", web),
        AUTH_SECRET: randomBytes(32).toString("hex"),
        VINTILHA_APP_ENABLED: "true",
        ...keys,
        ...storage,
      }),
      "database-bootstrap.env": envFile({
        DATABASE_ADMIN_URL: databaseUrl(config, "postgres", admin),
        DEVELOPMENT_DATABASE_NAME: config.DEV_POSTGRES_DB,
        DEVELOPMENT_WEB_PASSWORD: web,
        DEVELOPMENT_MIGRATOR_PASSWORD: migrator,
        DEVELOPMENT_WORKER_PASSWORD: worker,
        VINTILHA_LOCAL_BOOTSTRAP: "true",
      }),
      "migrations.env": envFile({
        DATABASE_MIGRATIONS_URL: databaseUrl(
          config,
          "vintilha_migrator",
          migrator,
        ),
        VINTILHA_SYNTHETIC_DATABASE: "true",
      }),
      "provision.env": envFile({
        DATABASE_MIGRATIONS_URL: databaseUrl(
          config,
          "vintilha_migrator",
          migrator,
        ),
        VINTILHA_SYNTHETIC_DATABASE: "true",
        ...keys,
      }),
      "storage.env": envFile({ ...storage, VINTILHA_LOCAL_BOOTSTRAP: "true" }),
      "garage.env": envFile({
        GARAGE_DEFAULT_ACCESS_KEY: storageId,
        GARAGE_DEFAULT_SECRET_KEY: storageSecret,
        GARAGE_DEFAULT_BUCKET: config.DEV_OBJECT_STORAGE_BUCKET,
        GARAGE_RPC_SECRET: randomBytes(32).toString("hex"),
      }),
    };
    for (const [name, value] of Object.entries(files))
      await writeFile(join(staging, name), value, { mode: 0o600, flag: "wx" });
    await rename(staging, target);
    await verifyBundle(target);
    await prepareWorkerConfig(target);
    return { directory: target, created: true };
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}
