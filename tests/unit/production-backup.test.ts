import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const settings = {
  PGHOST: "postgres",
  PGUSER: "postgres",
  PGPASSWORD: "synthetic-secret",
  PGDATABASE: "vintilha",
  OBJECT_STORAGE_ENDPOINT: "http://garage:3900",
  OBJECT_STORAGE_REGION: "us-east-1",
  OBJECT_STORAGE_BUCKET: "private",
  OBJECT_STORAGE_ACCESS_KEY_ID: "synthetic",
  OBJECT_STORAGE_SECRET_ACCESS_KEY: "synthetic-secret",
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "synthetic",
  R2_SECRET_ACCESS_KEY: "synthetic-secret",
  R2_BUCKET: "backups",
  BACKUP_AGE_RECIPIENT: "age1synthetic",
  BACKUP_HEALTHCHECK_URL: "https://ping.example.invalid/id",
};

let home: string, capture: string;
/** Stands in for the image's programs; `date` fixes the day. */
const program = (name: string, body: string) =>
  writeFileSync(join(home, name), `#!/bin/sh\n${body}\n`, { mode: 0o700 });
const today = (day: string) =>
  program(
    "date",
    `case "$1" in +%d) echo ${day};; *T%H%M) echo 2026-12-${day}T0300;; *) echo now;; esac`,
  );
const run = (command: string[], env: Record<string, string> = {}) => {
  const result = spawnSync(
    "bash",
    [join(root, "docker/backup/backup.sh"), ...command],
    {
      env: {
        PATH: `${home}:/usr/bin:/bin`,
        NODE_ENV: "test",
        ...settings,
        ...env,
      },
      encoding: "utf8",
    },
  );
  const calls = existsSync(capture)
    ? readFileSync(capture, "utf8").trim().split("\n")
    : [];
  return {
    status: result.status,
    stdout: result.stdout,
    output: result.stdout + result.stderr,
    calls,
  };
};

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "vintilha-backup-"));
  capture = join(home, "calls");
  today("26");
  program("pg_dump", `echo "pg_dump $*" >> ${capture}; echo PGDMP`);
  program("age", `echo "age $*" >> ${capture}; tr A-Z a-z`);
  program(
    "rclone",
    `echo "rclone $*" >> ${capture}
[ "$1" = rcat ] && cat > ${home}/sent
[ "$1" = cat ] && echo object
exit 0`,
  );
  program("curl", `for last; do :; done; echo "ping $last" >> ${capture}`);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const dump = "r2:backups/postgres/daily/vintilha-2026-12-26T0300.dump.age";

describe("daily backup", () => {
  it("runs every day at 03:00 in Brasília", () => {
    const crontab = readFileSync(join(root, "docker/backup/crontab"), "utf8");
    expect(crontab).toBe("0 3 * * * /usr/local/bin/backup.sh run\n");
    const stage = readFileSync(join(root, "Dockerfile"), "utf8")
      .split(/^FROM /mu)
      .find((text) => /^\S+ AS backup\n/u.test(text));
    expect(stage).toContain("ENV TZ=America/Sao_Paulo");
  });
  it("uses the major version of the database it copies", () => {
    const version = (file: string) =>
      readFileSync(join(root, file), "utf8").match(
        /postgres:(\d+\.\d+)-(?:alpine|trixie)@/u,
      )?.[1];
    expect(version("Dockerfile")).toBe(version("compose.production.yaml"));
  });
  it("uses one Garage version everywhere, with the region of its configuration", () => {
    const read = (file: string) => readFileSync(join(root, file), "utf8");
    const images = [
      "compose.yaml",
      "compose.homolog.yaml",
      "compose.production.yaml",
      "scripts/test-postgres.mjs",
    ].map((file) => read(file).match(/dxflrs\/garage:[\w.@:]+/u)?.[0]);
    expect(images[0]).toBeDefined();
    expect(new Set(images).size).toBe(1);
    const region = read("docker/garage/garage.toml").match(
      /^s3_region = "(.+)"$/mu,
    )?.[1];
    for (const file of [".env.example", "homolog.env.example"])
      expect(read(file)).toContain(`DEV_OBJECT_STORAGE_REGION=${region}\n`);
  });
  it("names the object only once the encrypted dump is complete, then copies the files", () => {
    const result = run(["run"]);
    expect(result.status).toBe(0);
    expect(
      result.calls.filter((call) => !/^(pg_dump|age)/u.test(call)),
    ).toEqual([
      "ping https://ping.example.invalid/id/start",
      `rclone rcat ${dump}.partial`,
      `rclone moveto ${dump}.partial ${dump}`,
      "rclone copy app:private r2:backups/storage --stats-one-line --stats-log-level NOTICE",
      "ping https://ping.example.invalid/id",
    ]);
    // Without owners and grants, the restricted roles could not use a restored database.
    expect(result.calls).toContain("pg_dump --format=custom");
    expect(result.calls).toContain("age --recipient age1synthetic");
    expect(readFileSync(join(home, "sent"), "utf8")).toBe("pgdmp\n");
  });
  it("keeps a monthly copy on the first day", () => {
    today("01");
    const daily = dump.replace("12-26", "12-01");
    expect(run(["run"]).calls).toContain(
      `rclone copyto ${daily} ${daily.replace("daily", "monthly")}`,
    );
  });
  it("removes the partial object and reports when the dump fails", () => {
    program("pg_dump", "echo PGDMP; exit 3");
    const { status, calls } = run(["run"]);
    expect(status).toBe(3);
    expect(calls).toContain(`rclone deletefile ${dump}.partial`);
    expect(calls.at(-1)).toBe("ping https://ping.example.invalid/id/fail");
    expect(calls.join()).not.toMatch(/moveto|rclone copy/u);
  });
  it("does not fail when only the ping does", () => {
    program("curl", "exit 7");
    expect(run(["run"]).status).toBe(0);
  });
  it("reads one object and returns the files without deleting any", () => {
    const fetched = run(["fetch", "postgres/daily/x"]);
    expect(fetched.stdout).toBe("object\n");
    expect(fetched.calls).toEqual(["rclone cat r2:backups/postgres/daily/x"]);
    rmSync(capture);
    expect(run(["restore-storage"]).calls).toEqual([
      "rclone copy r2:backups/storage app:private --stats-one-line --stats-log-level NOTICE",
    ]);
  });
  it("names what is missing, never a value, before touching anything", () => {
    const result = run(["cron"], { R2_BUCKET: "", R2_ACCESS_KEY_ID: "" });
    expect(result.status).toBe(1);
    expect(result.output).toContain("R2_ACCESS_KEY_ID R2_BUCKET");
    expect(result.output).not.toContain("synthetic-secret");
    expect(
      run(["run"], { BACKUP_AGE_RECIPIENT: "AGE-SECRET-KEY-1X" }).output,
    ).toContain("public key");
    expect(result.calls).toEqual([]);
  });
});
