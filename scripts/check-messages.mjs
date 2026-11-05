import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = async (locale) =>
  JSON.parse(
    await readFile(
      new URL(`../src/messages/${locale}.json`, import.meta.url),
      "utf8",
    ),
  );
const [pt, en] = await Promise.all([read("pt-BR"), read("en")]);
function leaves(object, prefix = "") {
  return Object.entries(object)
    .flatMap(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof value === "string") {
        assert.ok(value.trim(), `Empty message: ${path}`);
        return [path];
      }
      return leaves(value, path);
    })
    .sort();
}
assert.deepEqual(
  leaves(en),
  leaves(pt),
  "Catalogs must cover the same message keys",
);
console.log(`pt-BR / en: ${leaves(pt).length} non-empty message keys match.`);
