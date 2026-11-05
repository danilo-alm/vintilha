import { constants } from "node:fs";
import { open, rename, rm, writeFile } from "node:fs/promises";
import { z } from "zod";

export const defaultWorkerHealthFile = "/tmp/vintilha-worker-health";
const idSchema = z.string().uuid();
/** Opaque local process identity only. The database remains the authority for its health. */
export async function writeWorkerHealthFile(path: string, id: string) {
  if (!path.startsWith("/") || !idSchema.safeParse(id).success)
    throw new Error("Invalid worker health marker");
  const temporary = `${path}.${id}`;
  try {
    await writeFile(temporary, id, { mode: 0o600, flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}
export async function readWorkerHealthFile(path: string) {
  if (!path.startsWith("/")) throw new Error("Invalid worker health marker");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (
      !stat.isFile() ||
      stat.size > 64 ||
      (stat.mode & 0o077) !== 0 ||
      (process.getuid && stat.uid !== process.getuid())
    )
      throw new Error("Invalid worker health marker");
    return idSchema.parse((await file.readFile("utf8")).trim());
  } finally {
    await file.close();
  }
}
