import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";
import { protectedTables } from "@/bootstrap/check-development";

/** `dev:check` fails on any table it does not know, so a migration must bring its table here. */
it("knows every table the migrations leave in the financial schema", async () => {
  const names = (await readdir("migrations"))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const tables = new Set<string>();
  for (const name of names) {
    const sql = await readFile(join("migrations", name), "utf8");
    const statements =
      /(CREATE TABLE(?: IF NOT EXISTS)?|DROP TABLE(?: IF EXISTS)?)\s+"?vintilha"?\."?(\w+)"?/giu;
    for (const [, action, table] of sql.matchAll(statements))
      if (/^create/iu.test(action!)) tables.add(table!);
      else tables.delete(table!);
  }
  expect([...protectedTables].sort()).toEqual([...tables].sort());
});
