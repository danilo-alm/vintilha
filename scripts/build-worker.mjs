import { readFile } from "node:fs/promises";
import { build } from "esbuild";

// The image installs these packages and nothing else; anything not listed goes inside the bundle.
const runtime = JSON.parse(
  await readFile("tools/worker-runtime/package.json", "utf8"),
);

await build({
  entryPoints: ["scripts/worker.mts", "scripts/check-worker.mts"],
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node26",
  external: Object.keys(runtime.dependencies),
  sourcemap: false,
});
