import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { injectPolpTestTransport } from "./e2e-polp-transport.mjs";

// An allowlisted snapshot avoids sharing Next's dev lock/artifacts with an open app.
// No .env, secrets, Git metadata or user data are copied into the test server.
const directory = mkdtempSync(join(tmpdir(), "vintilha-e2e-"));
const require = createRequire(import.meta.url);
const production = process.env.VINTILHA_E2E_PRODUCTION === "true";
const localInter = process.env.VINTILHA_E2E_LOCAL_INTER === "true";
try {
  if (production && localInter)
    throw new Error(
      "Choose production bundle or development font capture, not both",
    );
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
  if (localInter) {
    // Production keeps the private runtime disabled. Authoring therefore retains
    // the real development/test runtime and changes only the font's transport in
    // this disposable source copy, using the exact compiled production font bytes.
    const cssDirectory = resolve(".next/static/css");
    const css = readdirSync(cssDirectory)
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(cssDirectory, name), "utf8"))
      .join("\n");
    const face = [...css.matchAll(/@font-face\s*\{[^}]*\}/gu)]
      .map((match) => match[0])
      .find(
        (block) =>
          /font-family:\s*["']?Inter["']?;/iu.test(block) &&
          /font-style:\s*normal/iu.test(block) &&
          /font-weight:\s*100\s+900/iu.test(block) &&
          /unicode-range:\s*u\+(?:00\?\?|0000-00ff)/iu.test(block),
      );
    const url = face?.match(/src:\s*url\((["']?)([^)'"\s]+)\1\)/iu)?.[2];
    if (!url || !/^\/_next\/static\/media\/[a-z\d_.-]+\.woff2$/iu.test(url))
      throw new Error(
        "Build with a real variable Latin Inter face required for capture",
      );
    const bytes = readFileSync(
      resolve(".next/static/media", url.split("/").at(-1)),
    );
    if (bytes.subarray(0, 4).toString() !== "wOF2")
      throw new Error("Compiled Inter file is not WOFF2");
    writeFileSync(join(directory, "src/app/capture-inter.woff2"), bytes);
    const layoutPath = join(directory, "src/app/layout.tsx");
    const original = readFileSync(layoutPath, "utf8");
    const layout = original
      .replace(
        'import { Inter } from "next/font/google";',
        'import localFont from "next/font/local";',
      )
      .replace(
        /const inter = Inter\(\{[^}]*\}\);/u,
        `const inter = localFont({
  src: "./capture-inter.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
  declarations: [{ prop: "font-family", value: "Inter" }],
});`,
      );
    if (layout === original || layout.includes('from "next/font/google"'))
      throw new Error(
        "Unexpected layout font declaration; no capture rewrite performed",
      );
    writeFileSync(layoutPath, layout);
    console.log(
      `Capture Inter: production WOFF2 sha256 ${createHash("sha256").update(bytes).digest("hex")}`,
    );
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
  ${production ? "output: undefined," : "onDemandEntries: { maxInactiveAge: 60 * 60 * 1000, pagesBufferLength: 256 },"}
};
`,
  );
  const child = spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      ...(production ? ["start"] : ["dev", "--webpack"]),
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
        NODE_ENV: production ? "production" : process.env.NODE_ENV,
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
