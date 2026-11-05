import { randomBytes } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect } from "vitest";
import { prepareDevelopmentKeyVolumes } from "@/bootstrap/development-keys";

it("gives the worker only its financial KEK, preserves existing material and refuses mismatches", async () => {
  const root = await mkdtemp(join(tmpdir(), "vintilha-key-volumes-")),
    source = join(root, "source"),
    web = join(root, "web"),
    worker = join(root, "worker");
  const owner = { uid: process.getuid!(), gid: process.getgid!() };
  const targets = [
    { directory: web, names: ["kek.bin", "identity-index.bin"] },
    { directory: worker, names: ["kek.bin"] },
  ];
  try {
    await mkdir(source);
    const kek = randomBytes(32),
      index = randomBytes(32);
    await writeFile(join(source, "kek.bin"), kek);
    await writeFile(join(source, "identity-index.bin"), index);
    await prepareDevelopmentKeyVolumes(source, targets, owner);
    expect(await readdir(worker)).toEqual(["kek.bin"]);
    expect((await readdir(web)).sort()).toEqual([
      "identity-index.bin",
      "kek.bin",
    ]);
    expect(await readFile(join(worker, "kek.bin"))).toEqual(kek);
    expect((await stat(join(worker, "kek.bin"))).mode & 0o777).toBe(0o600);
    await prepareDevelopmentKeyVolumes(source, targets, owner);
    await writeFile(join(source, "kek.bin"), randomBytes(32));
    await expect(
      prepareDevelopmentKeyVolumes(source, targets, owner),
    ).rejects.toThrow("Development keys differ");
    expect(await readFile(join(worker, "kek.bin"))).toEqual(kek);
    await writeFile(join(source, "kek.bin"), kek);
    await rm(join(worker, "kek.bin"));
    await symlink(join(source, "kek.bin"), join(worker, "kek.bin"));
    await expect(
      prepareDevelopmentKeyVolumes(source, targets, owner),
    ).rejects.toThrow();
    await expect(
      prepareDevelopmentKeyVolumes(
        source,
        [{ directory: join(root, "invalid"), names: ["other.key"] }],
        owner,
      ),
    ).rejects.toThrow("Invalid development key purpose");
    await writeFile(join(source, "identity-index.bin"), Buffer.alloc(31));
    await expect(
      prepareDevelopmentKeyVolumes(
        source,
        [{ directory: web, names: ["identity-index.bin"] }],
        owner,
      ),
    ).rejects.toThrow("Invalid development key");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
