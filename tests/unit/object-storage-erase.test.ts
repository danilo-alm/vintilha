import { beforeEach, describe, expect, it, vi } from "vitest";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@aws-sdk/client-s3", () => {
  const command = (type: string) =>
    class {
      type = type;
      constructor(readonly input: Record<string, unknown>) {}
    };
  return {
    S3Client: class {
      send = send;
    },
    DeleteObjectCommand: command("delete"),
    DeleteObjectsCommand: command("deleteMany"),
    GetObjectCommand: command("get"),
    HeadBucketCommand: command("head"),
    ListObjectsV2Command: command("list"),
    PutObjectCommand: command("put"),
  };
});

import { S3ObjectStorage } from "@/adapters/storage/object-storage";

const tenant = "00000000-0000-4000-8000-000000000001";
const storage = () =>
  new S3ObjectStorage({
    endpoint: "http://storage.synthetic.invalid",
    region: "synthetic",
    bucket: "synthetic-bucket",
    accessKeyId: "synthetic",
    secretAccessKey: "synthetic",
    forcePathStyle: true,
  });
type Sent = { type: string; input: Record<string, unknown> };
const sent = (type: string) =>
  send.mock.calls.map(([item]) => item as Sent).filter((v) => v.type === type);

describe("object storage for the administration console", () => {
  beforeEach(() => {
    send.mockReset();
  });

  it("checks the bucket without reading any object", async () => {
    send.mockResolvedValue({});
    await storage().reachable();
    expect(send).toHaveBeenCalledOnce();
    expect(sent("head")[0]?.input).toEqual({ Bucket: "synthetic-bucket" });
  });

  it("erases only under the tenant's own prefix, across every page", async () => {
    send.mockImplementation(async ({ type }: Sent) => {
      if (type !== "list") return {};
      return sent("list").length === 1
        ? {
            IsTruncated: true,
            Contents: [{ Key: `tenants/${tenant}/attachments/a` }],
          }
        : {
            IsTruncated: false,
            Contents: [{ Key: `tenants/${tenant}/attachments/b` }],
          };
    });
    await storage().erase(tenant);
    expect(sent("list").map((v) => v.input.Prefix)).toEqual([
      `tenants/${tenant}/`,
      `tenants/${tenant}/`,
    ]);
    expect(sent("deleteMany").map((v) => v.input.Delete)).toEqual([
      {
        Objects: [{ Key: `tenants/${tenant}/attachments/a` }],
        Quiet: true,
      },
      {
        Objects: [{ Key: `tenants/${tenant}/attachments/b` }],
        Quiet: true,
      },
    ]);
  });

  it("does nothing for a tenant with no objects", async () => {
    send.mockResolvedValue({ IsTruncated: false });
    await storage().erase(tenant);
    expect(sent("deleteMany")).toEqual([]);
  });

  it("fails when the storage refuses part of the deletion, so the caller can say it is pending", async () => {
    send.mockImplementation(async ({ type }: Sent) =>
      type === "list"
        ? { Contents: [{ Key: `tenants/${tenant}/attachments/a` }] }
        : { Errors: [{ Key: `tenants/${tenant}/attachments/a` }] },
    );
    await expect(storage().erase(tenant)).rejects.toThrow(
      "Object cleanup incomplete",
    );
  });
});
