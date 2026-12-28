import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(file), "utf8");

describe("versions kept in more than one file", () => {
  it("installs in the tools image the versions the root uses", () => {
    const root = JSON.parse(read("package.json"));
    const tools = JSON.parse(read("tools/homolog-runtime/package.json"));
    for (const [name, version] of Object.entries(tools.dependencies))
      expect(root.dependencies[name], name).toBe(version);
  });

  it("uses one major version of Node.js in images, bundles, types and CI", () => {
    const major = read(".nvmrc").trim();
    const images = [...read("Dockerfile").matchAll(/^FROM node:(\d+)/gmu)];
    expect(images.length).toBeGreaterThan(0);
    expect(new Set(images.map((match) => match[1]))).toEqual(new Set([major]));
    for (const file of [
      "scripts/build-worker.mjs",
      "scripts/build-homolog-tools.mjs",
    ])
      for (const [, target] of read(file).matchAll(/target: "node(\d+)"/gu))
        expect(target, file).toBe(major);
    expect(
      JSON.parse(read("package.json")).devDependencies["@types/node"],
    ).toMatch(new RegExp(`^${major}\\.`, "u"));
  });

  it("installs everything with the same pnpm", () => {
    const [root, ...others] = [
      "package.json",
      "mobile/package.json",
      "tools/homolog-runtime/package.json",
    ].map((file) => JSON.parse(read(file)).packageManager);
    expect(root).toMatch(/^pnpm@\d+\.\d+\.\d+$/u);
    for (const other of others) expect(other).toBe(root);
  });
});
