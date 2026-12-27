/// <reference types="node" />
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { institutions } from "@/modules/institutions/catalog";

it("has the logo of every institution of the catalog", () => {
  const source = readFileSync(
    new URL("../src/ui/institution-logos.ts", import.meta.url),
    "utf8",
  );
  const files = [...source.matchAll(/institutions\/([\w-]+\.svg)/g)].map(
    (match) => match[1],
  );
  const expected = institutions
    .flatMap((item) => (item.logo ? [item.logo.split("/").at(-1)] : []))
    .sort();
  expect(files.sort()).toEqual(expected);
});
