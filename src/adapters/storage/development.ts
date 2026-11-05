import { randomBytes, randomUUID } from "node:crypto";
import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  GetBucketPolicyCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { z } from "zod";

function storageConfiguration(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV === "production" || env.VINTILHA_LOCAL_BOOTSTRAP !== "true")
    throw new Error("Development storage bootstrap disabled");
  return z
    .object({
      OBJECT_STORAGE_ENDPOINT: z
        .url()
        .refine((value) =>
          ["http:", "https:"].includes(new URL(value).protocol),
        ),
      OBJECT_STORAGE_REGION: z.string().min(1),
      OBJECT_STORAGE_BUCKET: z
        .string()
        .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
      OBJECT_STORAGE_ACCESS_KEY_ID: z.string().min(16),
      OBJECT_STORAGE_SECRET_ACCESS_KEY: z.string().min(32),
      OBJECT_STORAGE_FORCE_PATH_STYLE: z.literal("true"),
    })
    .parse(env);
}
function status(error: unknown) {
  return error && typeof error === "object" && "$metadata" in error
    ? (error.$metadata as { httpStatusCode?: number })?.httpStatusCode
    : undefined;
}
function clientFor(config: ReturnType<typeof storageConfiguration>) {
  return new S3Client({
    endpoint: config.OBJECT_STORAGE_ENDPOINT,
    region: config.OBJECT_STORAGE_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: config.OBJECT_STORAGE_SECRET_ACCESS_KEY,
    },
  });
}

/** Bucket provisioning is operational; this is not an attachment or tenant-object API. */
export async function bootstrapDevelopmentStorage(env: NodeJS.ProcessEnv) {
  const config = storageConfiguration(env),
    client = clientFor(config),
    Bucket = config.OBJECT_STORAGE_BUCKET;
  try {
    try {
      await client.send(new HeadBucketCommand({ Bucket }));
    } catch (error) {
      if (status(error) !== 404) throw error;
      await client.send(new CreateBucketCommand({ Bucket }));
    }
    try {
      const policy = await client.send(new GetBucketPolicyCommand({ Bucket }));
      // No policy was created by this installer. Never silently replace an operator's policy.
      if (policy.Policy) throw new Error();
    } catch (error) {
      if (status(error) !== 404) throw error;
    }
    await checkDevelopmentStorage(env);
  } catch {
    throw new Error(
      "Development storage bootstrap failed; verify endpoint, credentials and private bucket policy",
    );
  } finally {
    client.destroy();
  }
}

export async function checkDevelopmentStorage(env: NodeJS.ProcessEnv) {
  const config = storageConfiguration(env),
    client = clientFor(config),
    Bucket = config.OBJECT_STORAGE_BUCKET;
  const Key = `checks/${randomUUID()}`,
    bytes = randomBytes(32);
  let written = false;
  try {
    await client.send(new HeadBucketCommand({ Bucket }));
    await client.send(new PutObjectCommand({ Bucket, Key, Body: bytes }));
    written = true;
    const found = await client.send(new GetObjectCommand({ Bucket, Key }));
    if (
      !found.Body ||
      !Buffer.from(await found.Body.transformToByteArray()).equals(bytes)
    )
      throw new Error();
    const anonymous = await fetch(
      `${config.OBJECT_STORAGE_ENDPOINT.replace(/\/$/u, "")}/${Bucket}/${Key}`,
      { signal: AbortSignal.timeout(5000) },
    );
    await anonymous.arrayBuffer();
    if (![401, 403].includes(anonymous.status)) throw new Error();
  } catch {
    throw new Error("Development storage check failed");
  } finally {
    try {
      if (written) await client.send(new DeleteObjectCommand({ Bucket, Key }));
    } finally {
      client.destroy();
    }
  }
}
