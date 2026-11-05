import { spawn, spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { parseEnv } from "node:util";
import { readProvisioningInput } from "../src/bootstrap/provisioning-input.ts";
import { formatProvisioningFailure } from "../src/bootstrap/provisioning-diagnostics.ts";
import { ProvisioningFailure } from "../src/modules/access/application/provisioning.ts";

// TS bootstrap is loaded via tsx; CLI orchestration never prints configuration values.
const { developmentPublicConfig, prepareDevelopmentConfig } =
  await import("../src/bootstrap/development-config.ts");
const action = process.argv[2] ?? "up";
const provisioning = action === "provision" || action === "provision-admin";
try {
  if (process.env.NODE_ENV === "production") {
    if (provisioning) throw new ProvisioningFailure(["environmentDisabled"]);
    throw new Error("Development commands are disabled in production");
  }
  // Reject malformed credentials locally, before Docker or private configuration.
  let provisioningInput;
  if (provisioning) {
    if (process.stdin.isTTY) throw new ProvisioningFailure(["emptyInput"]);
    provisioningInput = JSON.stringify(
      await readProvisioningInput(process.stdin),
    );
  }
  const defaults = parseEnv(
    await readFile(new URL("../.env.example", import.meta.url), "utf8"),
  );
  const config = developmentPublicConfig({ ...defaults, ...process.env });
  const directory = resolve(
    process.env.VINTILHA_DEV_CONFIG_DIR ?? ".secrets/development",
  );
  const project = process.env.COMPOSE_PROJECT_NAME ?? basename(process.cwd());
  if (!/^[a-z0-9][a-z0-9_-]*$/u.test(project))
    throw new Error("Invalid development project name");
  const volumes = spawnSync(
    "docker",
    [
      "volume",
      "ls",
      "--filter",
      `label=com.docker.compose.project=${project}`,
      "--format",
      "{{.Name}}",
    ],
    { encoding: "utf8" },
  );
  if (volumes.status !== 0) {
    if (provisioning) throw new ProvisioningFailure(["dockerUnavailable"]);
    throw new Error("Docker is unavailable");
  }
  await prepareDevelopmentConfig(directory, config, !!volumes.stdout.trim());
  const env = {
    ...process.env,
    ...Object.fromEntries(
      Object.entries(config).map(([key, value]) => [key, String(value)]),
    ),
    VINTILHA_DEV_CONFIG_DIR: directory,
  };
  const prefix = [
    "compose",
    "--env-file",
    "/dev/null",
    "--project-name",
    project,
    "--file",
    "compose.yaml",
  ];
  const commands = {
    up: ["up", "--build", "--detach", "--wait"],
    watch: ["up", "--build", "--watch"],
    down: ["down"],
    status: ["ps", "--all"],
    provision: ["run", "--build", "--rm", "--no-deps", "-T", "provision-user"],
    "provision-admin": [
      "run",
      "--build",
      "--rm",
      "--no-deps",
      "-T",
      "provision-admin",
    ],
    check: ["run", "--rm", "--no-deps", "check-development"],
    prepare: [],
  };
  if (!(action in commands))
    throw new Error(
      "Use up, watch, down, status, prepare, provision, provision-admin or check",
    );
  if (action === "prepare")
    console.log(
      "Private development configuration ready; existing keys and credentials preserved.",
    );
  else {
    const child = spawn("docker", [...prefix, ...commands[action]], {
      env,
      stdio: provisioning ? ["pipe", "inherit", "inherit"] : "inherit",
    });
    if (provisioningInput !== undefined) {
      child.stdin.on("error", () => {
        /* Child exit reports a failed command. */
      });
      child.stdin.end(provisioningInput);
    }
    for (const signal of ["SIGINT", "SIGTERM"])
      process.once(signal, () => child.kill(signal));
    process.exitCode = await new Promise((resolve) => {
      child.once("exit", (code) => resolve(code ?? 1));
      child.once("error", () => resolve(1));
    });
  }
} catch (error) {
  // Only controlled bootstrap errors; never echo environment, DSNs, SDK errors or file bodies.
  const message =
    error instanceof Error &&
    /^(Development|Persistent volumes|Docker is unavailable|Invalid development|Use up)/u.test(
      error.message,
    )
      ? error.message
      : "Development setup failed; verify Docker, public settings and the private configuration directory";
  console.error(
    error instanceof ProvisioningFailure
      ? formatProvisioningFailure(
          error,
          action === "provision-admin",
          process.env,
        )
      : message,
  );
  process.exitCode = 1;
}
