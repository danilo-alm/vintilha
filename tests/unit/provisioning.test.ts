import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { describe, expect, it } from "vitest";
import {
  readProvisioningInput,
  validateProvisioningInput,
} from "@/bootstrap/provisioning-input";
import {
  formatProvisioningFailure,
  formatProvisioningSuccess,
} from "@/bootstrap/provisioning-diagnostics";
import { ConfigurationFailure } from "@/bootstrap/runtime-config";
import {
  ProvisioningFailure,
  type ProvisioningProblem,
} from "@/modules/access/application/provisioning";
import { provisioningPersistenceFailure } from "@/adapters/identity/provisioning-errors";
import { ProtectionFailure } from "@/modules/protection/application/encryption";
import { ApplicationFailure } from "@/modules/access/application/access";

const user = {
  email: "cli@synthetic.invalid",
  name: "Usuário sintético",
  password: "Synthetic CLI password 2026!",
};
const sensitive = "SYNTHETIC-PRIVATE-INPUT-DO-NOT-PRINT";
async function* chunks(...values: (string | Uint8Array)[]) {
  yield* values;
}
function message(error: unknown, locale = "pt-BR") {
  return formatProvisioningFailure(error, true, {
    VINTILHA_CLI_LOCALE: locale,
  });
}

describe("operational provisioning diagnostics", () => {
  it.each([
    ["", "emptyInput"],
    ["   \n", "emptyInput"],
    [`{"password":"${sensitive}",}`, "invalidJson"],
    [JSON.stringify({ ...user, password: "short" }), "passwordTooShort"],
    [JSON.stringify({ ...user, password: "" }), "passwordRequired"],
    [JSON.stringify({ ...user, password: 123456789012 }), "passwordRequired"],
    [JSON.stringify({ ...user, password: "x".repeat(129) }), "passwordTooLong"],
    [JSON.stringify({ ...user, email: sensitive }), "emailInvalid"],
    [JSON.stringify({ ...user, name: " " }), "nameInvalid"],
    [JSON.stringify({ ...user, role: sensitive }), "unknownFields"],
    [JSON.stringify(null), "inputObject"],
    [JSON.stringify([user]), "inputObject"],
    ["x".repeat(4097), "inputTooLarge"],
  ])(
    "rejects invalid stdin with a fixed reason (%s)",
    async (input, expected) => {
      await expect(readProvisioningInput(chunks(input))).rejects.toMatchObject({
        problems: [expected],
      });
      try {
        await readProvisioningInput(chunks(input));
      } catch (error) {
        for (const locale of ["pt-BR", "en"]) {
          expect(message(error, locale)).not.toContain(sensitive);
          expect(error).not.toHaveProperty("cause");
        }
      }
    },
  );
  it("handles split UTF-8 and exact password boundaries without changing the password", async () => {
    const bytes = Buffer.from(JSON.stringify(user));
    expect(
      await readProvisioningInput(
        chunks(...[...bytes].map((value) => Uint8Array.of(value))),
      ),
    ).toEqual(user);
    for (const length of [12, 128])
      expect(
        validateProvisioningInput({ ...user, password: "x".repeat(length) })
          .password,
      ).toHaveLength(length);
    await expect(
      readProvisioningInput(chunks(Uint8Array.of(255))),
    ).rejects.toMatchObject({ problems: ["invalidJson"] });
  });
  it("reports every invalid field together, including empty password", () => {
    try {
      validateProvisioningInput({ email: "invalid", name: "", password: "" });
      expect.fail();
    } catch (error) {
      expect(error).toMatchObject({
        problems: ["emailInvalid", "nameInvalid", "passwordRequired"],
      });
      expect(message(error)).toContain("12 a 128");
      expect(message(error)).toContain("email");
      expect(message(error)).toContain("name");
    }
  });
  it("sanitizes stream, parser, provider and unexpected errors", async () => {
    async function* broken() {
      yield "{";
      throw new Error(sensitive);
    }
    await expect(readProvisioningInput(broken())).rejects.toMatchObject({
      problems: ["inputRead"],
    });
    for (const error of [
      new Error(sensitive),
      { message: sensitive, detail: sensitive, cause: new Error(sensitive) },
      new ProtectionFailure("unavailable"),
      new ConfigurationFailure([sensitive]),
    ]) {
      for (const locale of ["pt-BR", "en"]) {
        const text = message(error, locale);
        expect(text).not.toContain(sensitive);
        expect(text.length).toBeGreaterThan(50);
      }
    }
  });
  it.each([
    [
      { code: "23505", constraint: "one_platform_administrator" },
      "administratorExists",
    ],
    [{ code: "23505", constraint: "records_model_lookup_key" }, "emailExists"],
    [{ code: "42P01" }, "schemaOutdated"],
    [{ code: "42703" }, "schemaOutdated"],
    [{ code: "3F000" }, "schemaOutdated"],
    [{ code: "42501" }, "databasePermissions"],
    [{ code: "28P01" }, "databaseAuthentication"],
    [{ code: "ECONNREFUSED" }, "databaseUnavailable"],
    [{ code: "ETIMEDOUT" }, "databaseUnavailable"],
    [{ code: "08006" }, "databaseUnavailable"],
    [{ code: sensitive }, "unavailable"],
  ])(
    "translates pg metadata without retaining vendor input",
    (metadata, problem) => {
      const error = provisioningPersistenceFailure({
        ...metadata,
        message: sensitive,
        detail: sensitive,
        query: sensitive,
      });
      expect(error.problems).toEqual([problem]);
      expect(error).not.toHaveProperty("cause");
      for (const locale of ["pt-BR", "en"])
        expect(message(error, locale)).not.toContain(sensitive);
    },
  );
  it("preserves typed reasons and distinguishes configuration, role and duplicates", () => {
    const failure = new ProvisioningFailure(["administratorExists"]);
    expect(provisioningPersistenceFailure(failure)).toBe(failure);
    expect(
      provisioningPersistenceFailure(new ApplicationFailure("conflict"))
        .problems,
    ).toEqual(["emailExists"]);
    expect(
      provisioningPersistenceFailure(new ApplicationFailure("forbidden"))
        .problems,
    ).toEqual(["operationalIdentity"]);
    const error = new ConfigurationFailure([
      "DATABASE_MIGRATIONS_URL",
      "AUTH_INDEX_KEY_PATH",
      "INSTALLATION_ID",
    ]);
    for (const locale of ["pt-BR", "en"]) {
      const text = message(error, locale);
      for (const field of error.variables) expect(text).toContain(field);
    }
    expect(message(failure)).toContain("Já existe um administrador");
    expect(message(failure, "en")).toContain("administrator already exists");
    expect(
      message(new ProvisioningFailure([sensitive as ProvisioningProblem])),
    ).not.toContain(sensitive);
  });
  it("localizes successful results without returning credentials", () => {
    const result = {
      userId: "synthetic-user-id",
      tenantId: "synthetic-tenant-id",
    };
    for (const locale of ["pt-BR", "en"]) {
      expect(
        formatProvisioningSuccess(result, true, {
          VINTILHA_CLI_LOCALE: locale,
        }),
      ).toContain(result.userId);
      expect(
        formatProvisioningSuccess(result, false, {
          VINTILHA_CLI_LOCALE: locale,
        }),
      ).toContain(result.tenantId);
    }
  });
  it.each([
    ["scripts/provision-admin.mts", []],
    ["scripts/provision-user.mts", []],
    ["scripts/development.mjs", ["provision-admin"]],
    ["scripts/development.mjs", ["provision"]],
  ])(
    "reports a short password before Docker or database access through %s",
    (script, args) => {
      for (const locale of ["pt-BR", "en"]) {
        const run = spawnSync(
          process.execPath,
          ["--import", "tsx", script, ...args],
          {
            cwd: process.cwd(),
            env: {
              PATH: process.env.PATH,
              NODE_ENV: "test",
              VINTILHA_CLI_LOCALE: locale,
            },
            input: JSON.stringify({ ...user, password: "short" }),
            encoding: "utf8",
            timeout: 10000,
          },
        );
        expect(run.status).toBe(1);
        expect(run.stdout).toBe("");
        expect(run.stderr).toContain(
          locale === "en" ? "password field is too short" : "Senha muito curta",
        );
        expect(run.stderr).toContain("12");
        expect(run.stderr).not.toContain("Container");
        expect(run.stderr).not.toContain('"short"');
        expect(run.stderr).not.toContain(user.email);
      }
    },
  );
});

describe("provisioning stdin relay", () => {
  it.each([
    ["provision-admin", "provision-admin"],
    ["provision", "provision-user"],
  ])("forwards validated credentials privately to %s", (action, service) => {
    const directory = mkdtempSync(join(tmpdir(), "vintilha-cli-relay-"));
    try {
      const capture = join(directory, "received.json");
      writeFileSync(
        join(directory, "docker"),
        `#!/usr/bin/env node
const fs=require('node:fs');
const args=process.argv.slice(2);
if(args[0]==='volume')process.exit(0);
const chunks=[];
process.stdin.on('data',chunk=>chunks.push(chunk));
process.stdin.on('end',()=>{
  fs.writeFileSync(${JSON.stringify(capture)},JSON.stringify({args,input:JSON.parse(Buffer.concat(chunks).toString('utf8')),locale:process.env.VINTILHA_CLI_LOCALE}),{mode:0o600});
  process.stdout.write('Synthetic relay verified\\n');
});
`,
        { mode: 0o700 },
      );
      const input = {
        ...user,
        password: 'Synthetic "quoted" \u00e1 $() credential 2026!',
      };
      const run = spawnSync(
        process.execPath,
        ["--import", "tsx", "scripts/development.mjs", action],
        {
          cwd: process.cwd(),
          env: {
            PATH: [directory, dirname(process.execPath), process.env.PATH].join(
              ":",
            ),
            NODE_ENV: "test",
            VINTILHA_DEV_CONFIG_DIR: join(directory, "configuration"),
            COMPOSE_PROJECT_NAME: "vintilha-cli-synthetic",
            VINTILHA_CLI_LOCALE: "en",
          },
          input: JSON.stringify(input),
          encoding: "utf8",
          timeout: 15000,
        },
      );
      expect(run.status).toBe(0);
      expect(run.stderr).toBe("");
      expect(run.stdout).not.toContain(input.password);
      const received = JSON.parse(readFileSync(capture, "utf8"));
      expect(received.input).toEqual(input);
      expect(received.args).toContain("--build");
      expect(received.args.at(-1)).toBe(service);
      expect(received.locale).toBe("en");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
