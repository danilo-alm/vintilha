import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { PassThrough, Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
  askProvisioningInput,
  validateProvisioningInput,
} from "@/bootstrap/provisioning-input";
import {
  formatProvisioningFailure,
  formatProvisioningSuccess,
  provisioningPrompts,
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
const prompts = provisioningPrompts(true, {});
function piped(lines: string[]) {
  const output = new PassThrough();
  const result = askProvisioningInput(
    prompts,
    Readable.from(lines.map((line) => `${line}\n`)),
    output,
  );
  result.catch(() => {});
  return { result, shown: () => String(output.read() ?? "") };
}
/** A synthetic terminal: `type` waits for the question before answering, as a person does. */
function terminal() {
  const input = Object.assign(new PassThrough(), { isTTY: true });
  const output = new PassThrough();
  let screen = "";
  output.on("data", (chunk) => (screen += chunk));
  const result = askProvisioningInput(prompts, input, output);
  result.catch(() => {});
  return {
    result,
    shown: () => screen,
    async type(question: string, text: string, times = 1, enter = "\r") {
      await vi.waitFor(() =>
        expect(screen.split(question).length - 1).toBeGreaterThanOrEqual(times),
      );
      // The reader attaches right after the question is written.
      await new Promise((resolve) => setImmediate(resolve));
      input.write(text + enter);
    },
  };
}
function message(error: unknown, locale = "pt-BR") {
  return formatProvisioningFailure(error, true, {
    VINTILHA_CLI_LOCALE: locale,
  });
}

describe("operational provisioning diagnostics", () => {
  it.each([
    [["not-an-email"], "emailInvalid"],
    [[user.email, " "], "nameInvalid"],
    [[user.email, "x".repeat(81)], "nameInvalid"],
    [[user.email, user.name, ""], "passwordRequired"],
    [[user.email, user.name, "short"], "passwordTooShort"],
    [[user.email, user.name, "x".repeat(129)], "passwordTooLong"],
    [[], "cancelled"],
    [[user.email, user.name], "cancelled"],
  ])(
    "stops piped answers at the first invalid one (%#)",
    async (lines, code) => {
      const session = piped(lines);
      await expect(session.result).rejects.toMatchObject({ problems: [code] });
      expect(session.shown()).toBe("");
    },
  );
  it("takes piped answers with exact password boundaries, unchanged", async () => {
    for (const password of [
      "x".repeat(12),
      "x".repeat(128),
      ' "quoted" \u00e1 $() 2026! ',
    ])
      expect(
        await piped([`  ${user.email} `, ` ${user.name} `, password]).result,
      ).toEqual({ ...user, password });
  });
  it("asks in the terminal and never shows the password", async () => {
    const session = terminal();
    await session.type("E-mail: ", user.email);
    await session.type("Nome: ", user.name);
    await session.type("Senha (não aparece ao digitar): ", user.password);
    await session.type("Repita a senha: ", user.password);
    expect(await session.result).toEqual(user);
    expect(session.shown()).toContain(user.email);
    expect(session.shown()).not.toContain(user.password);
    expect(session.shown()).not.toContain(user.password.slice(0, 5));
  });
  it("asks again only what was wrong", async () => {
    const session = terminal();
    await session.type("E-mail: ", "invalid");
    await session.type("E-mail inválido", user.email);
    await session.type("Nome: ", user.name);
    await session.type("Senha (não aparece ao digitar): ", "short-pass");
    await session.type("Senha muito curta", user.password);
    await session.type("Repita a senha: ", `${user.password}x`);
    await session.type("As senhas não são iguais", user.password);
    await session.type("Repita a senha: ", user.password, 2);
    expect(await session.result).toEqual(user);
    expect(session.shown()).not.toContain("short-pass");
    expect(session.shown()).not.toContain(user.password);
  });
  it.each(["\u0003", "\u0004"])(
    "creates nothing when the person gives up (%j)",
    async (key) => {
      const session = terminal();
      await session.type("E-mail: ", user.email);
      await session.type("Nome: ", key, 1, "");
      await expect(session.result).rejects.toMatchObject({
        problems: ["cancelled"],
      });
    },
  );
  it("reports every invalid field together, including empty password", () => {
    try {
      validateProvisioningInput({ email: "invalid", name: "", password: "" });
      expect.fail();
    } catch (error) {
      expect(error).toMatchObject({
        problems: ["emailInvalid", "nameInvalid", "passwordRequired"],
      });
      expect(message(error)).toContain("12 a 128");
      expect(message(error)).toContain("E-mail inválido");
      expect(message(error)).toContain("Nome inválido");
    }
  });
  it("sanitizes provider and unexpected errors", () => {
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
  it.each(["scripts/provision-admin.mts", "scripts/provision-user.mts"])(
    "reports a short password before any configuration or database access through %s",
    (script) => {
      for (const locale of ["pt-BR", "en"]) {
        const run = spawnSync(process.execPath, ["--import", "tsx", script], {
          cwd: process.cwd(),
          env: {
            PATH: process.env.PATH,
            NODE_ENV: "test",
            VINTILHA_CLI_LOCALE: locale,
          },
          input: `${user.email}\n${user.name}\nshort\n`,
          encoding: "utf8",
          timeout: 10000,
        });
        expect(run.status).toBe(1);
        expect(run.stdout).toBe("");
        expect(run.stderr).toContain(
          locale === "en" ? "password is too short" : "Senha muito curta",
        );
        expect(run.stderr).toContain("12");
        expect(run.stderr).not.toContain(user.email);
      }
    },
  );
});

describe("provisioning stdin relay", () => {
  it.each([
    ["provision-admin", "provision-admin"],
    ["provision", "provision-user"],
  ])("forwards the answers privately to %s", (action, service) => {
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
  fs.writeFileSync(${JSON.stringify(capture)},JSON.stringify({args,input:Buffer.concat(chunks).toString('utf8'),locale:process.env.VINTILHA_CLI_LOCALE}),{mode:0o600});
  process.stdout.write('Synthetic relay verified\\n');
});
`,
        { mode: 0o700 },
      );
      const password = 'Synthetic "quoted" \u00e1 $() credential 2026!';
      const input = `${user.email}\n${user.name}\n${password}\n`;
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
          input,
          encoding: "utf8",
          timeout: 15000,
        },
      );
      expect(run.status).toBe(0);
      expect(run.stderr).toBe("");
      expect(run.stdout).not.toContain(password);
      const received = JSON.parse(readFileSync(capture, "utf8"));
      expect(received.input).toBe(input);
      expect(received.args).toContain("--build");
      // A pipe gets no terminal; a person's terminal is passed on by leaving -T out.
      expect(received.args.slice(-2)).toEqual(["-T", service]);
      expect(received.locale).toBe("en");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
