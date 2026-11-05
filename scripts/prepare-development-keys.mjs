import { constants } from "node:fs";
import {
  chmod,
  chown,
  mkdir,
  open,
  readFile,
  writeFile,
} from "node:fs/promises";

try {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VINTILHA_SYNTHETIC_DATABASE !== "true"
  )
    throw new Error();
  const directory = "/run/vintilha-keys";
  await mkdir(directory, { recursive: true, mode: 0o700 });
  for (const name of ["kek.bin", "identity-index.bin"]) {
    const bytes = await readFile(`/run/secrets/${name}`);
    if (bytes.length !== 32) throw new Error();
    const target = `${directory}/${name}`;
    try {
      const existing = await open(
        target,
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      try {
        if (!(await existing.readFile()).equals(bytes)) throw new Error();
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
    await chown(target, 1000, 1000);
    await chmod(target, 0o600);
  }
  await chown(directory, 1000, 1000);
  await chmod(directory, 0o700);
  console.log("Development key volume ready; no key was replaced.");
} catch {
  console.error(
    "Development keys unavailable or inconsistent. Restore matching source keys; existing keys were not replaced.",
  );
  process.exitCode = 1;
}
