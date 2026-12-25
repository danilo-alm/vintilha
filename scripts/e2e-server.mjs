import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { injectPolpTestTransport } from "./e2e-polp-transport.mjs";

// An allowlisted snapshot avoids sharing Next's dev lock/artifacts with an open app.
// No .env, secrets, Git metadata or user data are copied into the test server.
const directory = mkdtempSync(join(tmpdir(), "vintilha-e2e-"));
const require = createRequire(import.meta.url);
const production = process.env.VINTILHA_E2E_PRODUCTION === "true";
// Builds the disposable copy and serves the result: the same code people get, and much faster per
// page than the development server, which works again on every request.
const compiled = process.env.VINTILHA_E2E_COMPILED === "true";
try {
  for (const source of [
    "src",
    "public",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "next.config.ts",
    "postcss.config.mjs",
    "next-env.d.ts",
  ]) {
    cpSync(resolve(source), join(directory, source), {
      recursive: true,
      filter: (path) =>
        !path.split(/[\\/]/u).some((part) => part.startsWith(".env")),
    });
  }
  symlinkSync(resolve("node_modules"), join(directory, "node_modules"), "dir");
  // Inject a loopback transport into the disposable source copy, never into product configuration.
  if (process.env.VINTILHA_TEST_POLP_ORIGIN) {
    const testOrigin = new URL(process.env.VINTILHA_TEST_POLP_ORIGIN);
    if (
      production ||
      testOrigin.protocol !== "http:" ||
      testOrigin.hostname !== "127.0.0.1"
    )
      throw new Error("Invalid test provider");
    const composition = join(directory, "src/bootstrap/open-finance.ts");
    const source = injectPolpTestTransport(
      readFileSync(composition, "utf8"),
      testOrigin.origin,
    );
    writeFileSync(composition, source);
  }
  if (production) {
    // Only executable build output and runtime manifests. Never copy standalone
    // (which may contain .env), development artifacts, caches, traces or secrets.
    readFileSync(resolve(".next/BUILD_ID"), "utf8");
    mkdirSync(join(directory, ".next"));
    for (const source of [
      "server",
      "static",
      "BUILD_ID",
      "package.json",
      "app-path-routes-manifest.json",
      "build-manifest.json",
      "export-marker.json",
      "images-manifest.json",
      "prerender-manifest.json",
      "react-loadable-manifest.json",
      "required-server-files.json",
      "required-server-files.js",
      "routes-manifest.json",
    ]) {
      cpSync(resolve(".next", source), join(directory, ".next", source), {
        recursive: true,
        filter: (path) =>
          !path.split(/[\\/]/u).some((part) => part.startsWith(".env")),
      });
    }
  }
  // Keep warmed bundles for the whole suite. Next dev's short eviction window
  // can otherwise rebuild a route while another page is changing locale/editing,
  // aborting the browser transition. This override exists only in the temp copy.
  renameSync(
    join(directory, "next.config.ts"),
    join(directory, "next.test-base.config.ts"),
  );
  writeFileSync(
    join(directory, "next.config.ts"),
    `import config from "./next.test-base.config";
export default {
  ...config,
  ${production || compiled ? "output: undefined," : "onDemandEntries: { maxInactiveAge: 60 * 60 * 1000, pagesBufferLength: 256 },"}
};
`,
  );
  const next = require.resolve("next/dist/bin/next");
  if (compiled) {
    const started = Date.now();
    const build = spawnSync(process.execPath, [next, "build", "--webpack"], {
      cwd: directory,
      env: {
        ...process.env,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: "inherit",
    });
    if (build.status !== 0) throw new Error("The test build failed");
    console.info(`Built in ${Math.round((Date.now() - started) / 1000)}s`);
  }
  const child = spawn(
    process.execPath,
    [
      next,
      ...(production || compiled ? ["start"] : ["dev", "--webpack"]),
      "--hostname",
      "127.0.0.1",
      "--port",
      process.env.PLAYWRIGHT_PORT ?? "3100",
    ],
    {
      cwd: directory,
      // A restart near the heap limit would drop requests mid-journey, and every route stays compiled
      // here. Next's own default is half of the machine's memory; this suite needs a bit more.
      env: {
        ...process.env,
        NODE_ENV: production || compiled ? "production" : process.env.NODE_ENV,
        NODE_OPTIONS: `--max-old-space-size=${Math.floor((totalmem() / 1048576) * 0.65)}`,
      },
      stdio: "inherit",
    },
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => child.kill(signal));
  child.on("exit", (code) => {
    rmSync(directory, { recursive: true, force: true });
    process.exit(code ?? 0);
  });
  child.on("error", () => {
    rmSync(directory, { recursive: true, force: true });
    process.exit(1);
  });
} catch (error) {
  rmSync(directory, { recursive: true, force: true });
  throw error;
}
