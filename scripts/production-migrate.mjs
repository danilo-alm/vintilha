import { spawnSync } from "node:child_process";

// Host launcher uses Node built-ins only. Compose resolves the image tag and secret path.
// Capture Docker output too: vendor/configuration failures can contain credentials.
const result = spawnSync(
  "docker",
  [
    "compose",
    "--env-file",
    ".env.production",
    "--project-name",
    "vintilha",
    "--file",
    "compose.production.yaml",
    "--profile",
    "migrations",
    "run",
    "--rm",
    "--no-deps",
    "-T",
    "migrate",
  ],
  { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" },
);
if (result.error || result.status !== 0) {
  console.error(
    "Production migrations failed; verify .env.production, the private migration secret, Docker/GHCR access, migrator permissions and migration compatibility. Services were not updated. No runtime fallback.",
  );
  process.exitCode = 1;
} else {
  console.log(
    "Production migrations applied. Private production data remains blocked.",
  );
}
