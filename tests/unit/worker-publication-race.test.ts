import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import {
  ReportFiles,
  type FileClaim,
  type ReportFile,
} from "@/modules/reports/application/files";

it("keeps the winning PDF when an older attempt finishes its rollback cleanup late", async () => {
  // The first upload succeeded but its DB transaction rolled back. Its S3 DELETE is delayed;
  // after the lease expires a second attempt publishes successfully before that DELETE arrives.
  // A single key shared by attempts lets the delayed cleanup erase the winning PDF.
  const owner = { tenantId: randomUUID(), actorId: randomUUID() };
  const file: ReportFile = {
    id: randomUUID(),
    reportId: randomUUID(),
    locale: "en",
    status: "pending",
    objectId: null,
  };
  const claims: FileClaim[] = [
    { file, attemptId: randomUUID() },
    { file, attemptId: randomUUID() },
  ];
  const objects = new Map<string, Uint8Array>();
  let releaseDelete!: () => void;
  let deleting!: () => void;
  const deleted = new Promise<void>((done) => {
    releaseDelete = done;
  });
  const deletionStarted = new Promise<void>((done) => {
    deleting = done;
  });
  let publishCalls = 0;
  const repository = {
    request: vi.fn(async () => file),
    find: vi.fn(async () => file),
    pending: vi.fn(async () => [file.id]),
    claim: vi.fn(async () => claims.shift() ?? null),
    publish: vi.fn(
      async (
        _owner: unknown,
        _claim: FileClaim,
        upload: () => Promise<void>,
      ) => {
        const call = ++publishCalls;
        await upload();
        if (call === 1) throw new Error("Synthetic rollback after upload");
        file.status = "ready";
        file.objectId = _claim.attemptId;
        return true;
      },
    ),
    recoverPublication: async (
      _owner: unknown,
      current: FileClaim,
      discard: () => Promise<void>,
    ) => {
      if (file.status === "ready" && file.objectId === current.attemptId)
        return true;
      await discard();
      return false;
    },
    fail: vi.fn(async () => {}),
  };
  const service = new ReportFiles(
    { authorize: async () => owner },
    repository,
    { version: async () => ({}) as never },
    {
      put: async (key, bytes) => {
        objects.set(key, bytes);
      },
      get: async (key) => objects.get(key)!,
      delete: async (key) => {
        deleting();
        await deleted;
        objects.delete(key);
      },
    },
    {
      seal: async (_owner, _id, bytes) => bytes,
      open: async (_owner, _id, bytes) => bytes,
    },
    { render: async () => new Uint8Array([37, 80, 68, 70]) },
    () => ({
      title: "Synthetic",
      meta: [],
      sections: [],
      footer: "",
      emptyLabel: "",
    }),
  );
  const oldAttempt = service.generate(file.id).catch((error) => error);
  await deletionStarted;
  await service.generate(file.id);
  const winningKey = [...objects.keys()].at(-1)!;
  expect(file.status).toBe("ready");
  releaseDelete();
  await oldAttempt;
  expect(objects.has(winningKey)).toBe(true);
});

it("keeps an uploaded object when the ready commit succeeded but its acknowledgement was lost", async () => {
  // PostgreSQL committed ready/object_id, but the client lost its connection before receiving COMMIT's
  // response. The service cannot infer rollback from that rejection and delete the published object.
  const owner = { tenantId: randomUUID(), actorId: randomUUID() };
  const file: ReportFile = {
    id: randomUUID(),
    reportId: randomUUID(),
    locale: "en",
    status: "pending",
    objectId: null,
  };
  const claim: FileClaim = { file, attemptId: randomUUID() };
  const objects = new Map<string, Uint8Array>();
  const service = new ReportFiles(
    { authorize: async () => owner },
    {
      request: async () => file,
      find: async () => file,
      pending: async () => [],
      claim: async () => claim,
      publish: async (_owner, current, upload) => {
        await upload();
        file.status = "ready";
        file.objectId = current.attemptId;
        throw new Error("Synthetic lost COMMIT acknowledgement");
      },
      recoverPublication: async (_owner, current, discard) => {
        if (file.status === "ready" && file.objectId === current.attemptId)
          return true;
        await discard();
        return false;
      },
      fail: async () => {}, // SQL's WHERE status='processing' cannot undo the committed ready row.
    },
    { version: async () => ({}) as never },
    {
      put: async (key, bytes) => {
        objects.set(key, bytes);
      },
      get: async (key) => objects.get(key)!,
      delete: async (key) => {
        objects.delete(key);
      },
    },
    {
      seal: async (_owner, _id, bytes) => bytes,
      open: async (_owner, _id, bytes) => bytes,
    },
    { render: async () => new Uint8Array([37, 80, 68, 70]) },
    () => ({
      title: "Synthetic",
      meta: [],
      sections: [],
      footer: "",
      emptyLabel: "",
    }),
  );
  await service.generate(file.id).catch(() => {});
  expect(file.status).toBe("ready");
  expect(objects.size).toBe(1);
});
