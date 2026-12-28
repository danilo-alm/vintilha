import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

// Host launcher: only Node built-ins. The matching tools image supplies the CLI,
// including its validators; no installed dependencies, build, running container or Docker socket mount.
let directory, container;
function docker(args, capture = false) {
  const result = spawnSync("docker", args, {
    stdio: capture
      ? ["ignore", "pipe", "inherit"]
      : ["ignore", "inherit", "inherit"],
    encoding: "utf8",
  });
  if (result.error || result.status !== 0)
    throw new Error("Docker command failed");
  return result.stdout?.trim();
}
try {
  if (process.env.NODE_ENV === "production")
    throw new Error("Production disabled");
  const action = process.argv[2] ?? "up";
  if (
    ![
      "up",
      "down",
      "status",
      "prepare",
      "provision",
      "provision-admin",
      "check",
    ].includes(action)
  )
    throw new Error("Invalid action");
  const settings = {
    ...parseEnv(await readFile(".env.homolog", "utf8")),
    ...process.env,
  };
  const image = `${settings.VINTILHA_IMAGE_REPOSITORY ?? "ghcr.io/danilo-alm/vintilha"}-tools:${settings.VINTILHA_IMAGE_TAG ?? "latest"}`;
  docker(["pull", image]);
  directory = await mkdtemp(join(tmpdir(), "vintilha-homolog-cli-"));
  container = docker(["create", image], true);
  if (!container) throw new Error("Container unavailable");
  const bundle = join(directory, "host-cli.mjs");
  docker(["cp", `${container}:/app/dist/homolog-tools/host-cli.mjs`, bundle]);
  docker(["rm", container]);
  container = undefined;
  const child = spawn(process.execPath, [bundle, "homolog", action], {
    stdio: "inherit",
  });
  const signals = new Map(
    ["SIGINT", "SIGTERM"].map((signal) => [signal, () => child.kill(signal)]),
  );
  for (const [signal, handler] of signals) process.once(signal, handler);
  process.exitCode = await new Promise((resolve) => {
    child.once("exit", (code) => resolve(code ?? 1));
    child.once("error", () => resolve(1));
  });
  for (const [signal, handler] of signals)
    process.removeListener(signal, handler);
} catch {
  // Never print settings, stdin, filesystem errors or credentials.
  console.error(
    "Homologation launcher failed; verify .env.homolog, the action, non-production host runtime and Docker/GHCR access. No host dependency installation is required.",
  );
  process.exitCode = 1;
} finally {
  if (container) {
    try {
      docker(["rm", container]);
    } catch {
      /* Docker already reported the failure. */
    }
  }
  if (directory) await rm(directory, { recursive: true, force: true });
}
