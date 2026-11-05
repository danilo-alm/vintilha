import { constants } from "node:fs";
import {
  chmod,
  chown,
  mkdir,
  open,
  readFile,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";

/** Operational local-only key provisioning. Targets receive exactly their declared key material. */
export async function prepareDevelopmentKeyVolumes(
  sourceDirectory: string,
  targets: readonly { directory: string; names: readonly string[] }[],
  owner = { uid: 1000, gid: 1000 },
) {
  for (const { directory, names } of targets) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    for (const name of names) {
      if (!["kek.bin", "identity-index.bin"].includes(name))
        throw new Error("Invalid development key purpose");
      const bytes = await readFile(join(sourceDirectory, name));
      if (bytes.length !== 32) throw new Error("Invalid development key");
      const target = join(directory, name);
      try {
        const existing = await open(
          target,
          constants.O_RDONLY | constants.O_NOFOLLOW,
        );
        try {
          if (!(await existing.readFile()).equals(bytes))
            throw new Error("Development keys differ");
        } finally {
          await existing.close();
        }
      } catch (error) {
        if (!(
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "ENOENT"
        ))
          throw error;
        await writeFile(target, bytes, { mode: 0o600, flag: "wx" });
      }
      await chown(target, owner.uid, owner.gid);
      await chmod(target, 0o600);
    }
    await chown(directory, owner.uid, owner.gid);
    await chmod(directory, 0o700);
  }
}
