import { build } from "esbuild";

await build({
  entryPoints: [
    "scripts/prepare-development-keys.mjs",
    "scripts/bootstrap-development.mts",
    "scripts/migrate-synthetic.mts",
    "scripts/migrate-production.mts",
    "scripts/provision-user.mts",
    "scripts/provision-admin.mts",
  ],
  outdir: "dist/homolog-tools",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  sourcemap: false,
});

// Extracted and executed by the host launcher without node_modules. Keep every
// non-native import (validators and localized diagnostics included) in this file.
await build({
  entryPoints: ["scripts/development.mjs"],
  outfile: "dist/homolog-tools/host-cli.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: false,
});
