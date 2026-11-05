import { randomUUID } from "node:crypto";
import { chmod, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect } from "vitest";
import {
  readWorkerHealthFile,
  writeWorkerHealthFile,
} from "@/adapters/jobs/health-file";

it("stores only the local instance ID, replacing it atomically on restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "vintilha-worker-health-")),
    path = join(directory, "instance");
  try {
    const first = randomUUID(),
      second = randomUUID();
    await writeWorkerHealthFile(path, first);
    expect(await readWorkerHealthFile(path)).toBe(first);
    await writeWorkerHealthFile(path, second);
    expect(await readWorkerHealthFile(path)).toBe(second);
    await chmod(path, 0o644);
    await expect(readWorkerHealthFile(path)).rejects.toThrow(
      "Invalid worker health marker",
    );
    await chmod(path, 0o600);
    await writeFile(path, "not-a-process-id");
    await expect(readWorkerHealthFile(path)).rejects.toThrow();
    await writeFile(path, "a".repeat(65));
    await expect(readWorkerHealthFile(path)).rejects.toThrow(
      "Invalid worker health marker",
    );
    const link = join(directory, "link");
    await symlink(path, link);
    await expect(readWorkerHealthFile(link)).rejects.toThrow();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
it("refuses relative marker paths and malformed identities", async () => {
  await expect(writeWorkerHealthFile("relative", randomUUID())).rejects.toThrow(
    "Invalid worker health marker",
  );
  await expect(
    writeWorkerHealthFile("/tmp/worker-health-invalid", "invalid"),
  ).rejects.toThrow("Invalid worker health marker");
  await expect(readWorkerHealthFile("relative")).rejects.toThrow(
    "Invalid worker health marker",
  );
});
