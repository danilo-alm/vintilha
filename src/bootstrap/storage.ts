import { z } from "zod";
import { S3ObjectStorage } from "@/adapters/storage/object-storage";

export function objectStorageApplication(env = process.env) {
  return env.OBJECT_STORAGE_ENDPOINT
    ? new S3ObjectStorage(
        z
          .object({
            OBJECT_STORAGE_ENDPOINT: z.url(),
            OBJECT_STORAGE_REGION: z.string().min(1),
            OBJECT_STORAGE_BUCKET: z.string().min(1),
            OBJECT_STORAGE_ACCESS_KEY_ID: z.string().min(1),
            OBJECT_STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
            OBJECT_STORAGE_FORCE_PATH_STYLE: z.string().optional(),
          })
          .transform((env) => ({
            endpoint: env.OBJECT_STORAGE_ENDPOINT,
            region: env.OBJECT_STORAGE_REGION,
            bucket: env.OBJECT_STORAGE_BUCKET,
            accessKeyId: env.OBJECT_STORAGE_ACCESS_KEY_ID,
            secretAccessKey: env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
            forcePathStyle: env.OBJECT_STORAGE_FORCE_PATH_STYLE === "true",
          }))
          .parse(env),
      )
    : null;
}
