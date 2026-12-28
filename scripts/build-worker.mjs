import { build } from "esbuild";
await build({
  entryPoints: ["scripts/worker.mts", "scripts/check-worker.mts"],
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node26",
  packages: "external",
  sourcemap: false,
});
