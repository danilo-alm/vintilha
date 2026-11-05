import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type {
  ObjectCipher,
  ObjectStorage,
} from "@/modules/attachments/application/attachments";
import { sql } from "drizzle-orm";
import type {
  AccessContext,
  AccountCapability,
} from "@/modules/access/application/access";
import type { TenantObjectEraser } from "@/modules/administration/application/platform";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresDataKeys } from "@/adapters/postgres/data-keys";
import type { TenantDatabase } from "@/adapters/postgres/tenant-database";

/** S3-compatible adapter: RustFS in development, an external service in production. */
export class S3ObjectStorage implements ObjectStorage, TenantObjectEraser {
  private readonly client: S3Client;
  private readonly timeoutMs: number;
  constructor(
    private readonly config: {
      endpoint: string;
      region: string;
      bucket: string;
      accessKeyId: string;
      secretAccessKey: string;
      forcePathStyle: boolean;
    },
    options: { timeoutMs?: number; maxAttempts?: number } = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 30000;
    if (
      !Number.isInteger(this.timeoutMs) ||
      this.timeoutMs < 1 ||
      this.timeoutMs > 60000
    )
      throw new Error("Invalid storage timeout");
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      requestHandler: {
        connectionTimeout: Math.min(5000, this.timeoutMs),
        requestTimeout: this.timeoutMs,
        throwOnRequestTimeout: true,
      },
      ...(options.maxAttempts ? { maxAttempts: options.maxAttempts } : {}),
    });
  }
  private requestOptions() {
    return { abortSignal: AbortSignal.timeout(this.timeoutMs) };
  }
  async put(key: string, body: Uint8Array, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
      this.requestOptions(),
    );
  }
  async get(key: string) {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
      this.requestOptions(),
    );
    return new Uint8Array(await result.Body!.transformToByteArray());
  }
  async delete(key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
      this.requestOptions(),
    );
  }
  /** Health only: confirms the bucket answers with these credentials, reading no object. */
  close() {
    this.client.destroy();
  }
  async reachable() {
    await this.client.send(
      new HeadBucketCommand({ Bucket: this.config.bucket }),
      this.requestOptions(),
    );
  }
  /** Every private object lives under the tenant's prefix, so nothing has to list them in advance. */
  async erase(tenantId: string) {
    const Prefix = `tenants/${tenantId}/`;
    let more = true;
    while (more) {
      // Listing from the start each round: what was just deleted no longer appears.
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.config.bucket, Prefix }),
        this.requestOptions(),
      );
      const Objects = (page.Contents ?? []).flatMap(({ Key }) =>
        Key ? [{ Key }] : [],
      );
      if (Objects.length) {
        const result = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.config.bucket,
            Delete: { Objects, Quiet: true },
          }),
          this.requestOptions(),
        );
        if (result.Errors?.length) throw new Error("Object cleanup incomplete");
      }
      more = !!page.IsTruncated;
    }
  }
}
const scope = (context: AccessContext, id: string, purpose: string) => ({
  tenantId: context.tenantId,
  entityId: id,
  version: 1,
  purpose,
});
/** The tenant's data key sealed inside its own authorized unit of work. */
export class TenantObjectCipher implements ObjectCipher {
  constructor(
    private readonly database: TenantDatabase,
    private readonly keys: TenantKeyService,
    private readonly options: {
      purpose: string;
      read: AccountCapability;
      write: AccountCapability;
    } = {
      purpose: "attachment-object",
      read: "ledger:read",
      write: "ledger:write",
    },
  ) {}
  async seal(context: AccessContext, id: string, plain: Uint8Array) {
    return this.database.run(context, this.options.write, async (tx) => {
      await tx.execute(sql`SELECT 1`);
      const envelope = await this.keys
        .cipher(context.tenantId, new PostgresDataKeys(tx, context.tenantId))
        .seal(scope(context, id, this.options.purpose), plain);
      return new Uint8Array(Buffer.from(envelope, "utf8"));
    });
  }
  async open(context: AccessContext, id: string, sealed: Uint8Array) {
    return this.database.run(context, this.options.read, async (tx) =>
      this.keys
        .cipher(context.tenantId, new PostgresDataKeys(tx, context.tenantId))
        .open(
          scope(context, id, this.options.purpose),
          Buffer.from(sealed).toString("utf8"),
        ),
    );
  }
}
