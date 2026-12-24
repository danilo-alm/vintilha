// Mede o caminho dos dados financeiros em um PostgreSQL descartável, só com dados sintéticos.
// Cria e apaga apenas o próprio container. Não lê .env nem conecta a banco existente.
//   node scripts/medicao-dados-cifrados/run.mjs            medição completa (1.000, 5.000 e 20.000)
//   SIZES=200 REPEATS=2 node scripts/medicao-dados-cifrados/run.mjs     ensaio rápido
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

const image =
  "postgres:18.3-trixie@sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db";
const password = randomBytes(32).toString("hex");
const docker = (args, env = process.env) => {
  const result = spawnSync("docker", args, { encoding: "utf8", env });
  if (result.status !== 0) throw new Error("Docker operation failed");
  return result.stdout.trim();
};
let container;
const remove = () => {
  if (container)
    spawnSync("docker", ["rm", "--force", container], { stdio: "ignore" });
  container = undefined;
};
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    remove();
    process.exit(130);
  });
try {
  container = docker(
    [
      "run",
      "--rm",
      "--detach",
      "--label",
      "vintilha.medicao=dados-cifrados",
      "--tmpfs",
      "/var/lib/postgresql",
      "--publish",
      "127.0.0.1::5432",
      "--env",
      "POSTGRES_PASSWORD",
      "--env",
      "POSTGRES_DB=vintilha_synthetic",
      image,
    ],
    { ...process.env, POSTGRES_PASSWORD: password },
  );
  const port = docker(["port", container, "5432/tcp"]).split(":").at(-1);
  for (let attempt = 0; ; attempt++) {
    const probe = spawnSync(
      "docker",
      [
        "exec",
        container,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres",
        "-d",
        "vintilha_synthetic",
      ],
      { stdio: "ignore" },
    );
    if (probe.status === 0) break;
    if (attempt > 60) throw new Error("Temporary PostgreSQL not ready");
    await new Promise((done) => setTimeout(done, 500));
  }
  const pass = [
    "PATH",
    "HOME",
    "TMPDIR",
    "SIZES",
    "REPEATS",
    "LATENCIA_MS",
    "OUT",
  ];
  const child = spawn(
    process.execPath,
    [
      "--expose-gc",
      "--import",
      "tsx",
      "scripts/medicao-dados-cifrados/medir.mts",
    ],
    {
      stdio: "inherit",
      env: {
        ...Object.fromEntries(
          pass
            .filter((name) => process.env[name])
            .map((name) => [name, process.env[name]]),
        ),
        NODE_ENV: "test",
        MEDICAO_DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:${port}/vintilha_synthetic`,
      },
    },
  );
  process.exitCode = await new Promise((done) =>
    child.once("exit", (code) => done(code ?? 1)),
  );
} finally {
  remove();
}
