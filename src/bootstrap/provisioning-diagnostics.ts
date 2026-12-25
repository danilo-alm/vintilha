import pt from "@/messages/pt-BR.json";
import en from "@/messages/en.json";
import type { ProvisioningPrompts } from "./provisioning-input";
import { ConfigurationFailure } from "./runtime-config";
import { ProtectionFailure } from "@/modules/protection/application/encryption";
import {
  ProvisioningFailure,
  type ProvisioningProblem,
} from "@/modules/access/application/provisioning";

const settings: Record<string, ProvisioningProblem> = {
  DATABASE_MIGRATIONS_URL: "databaseConfiguration",
  AUTH_INDEX_KEY_PATH: "indexConfiguration",
  INSTALLATION_ID: "installationConfiguration",
  ENCRYPTION_KEY_PROVIDER: "providerConfiguration",
  LOCAL_KEK_PATH: "keyConfiguration",
  GCP_KMS_KEY_NAME: "keyConfiguration",
};
export function provisioningFailure(error: unknown): ProvisioningFailure {
  if (error instanceof ProvisioningFailure) return error;
  if (error instanceof ConfigurationFailure)
    return new ProvisioningFailure([
      ...new Set(
        error.variables.map((name) => settings[name] ?? "configuration"),
      ),
    ]);
  if (error instanceof ProtectionFailure)
    return new ProvisioningFailure(["protectionUnavailable"]);
  return new ProvisioningFailure(["unavailable"]);
}
function messages(env: Readonly<Record<string, string | undefined>>) {
  return env.VINTILHA_CLI_LOCALE === "en"
    ? en.ProvisioningCli
    : pt.ProvisioningCli;
}
export function provisioningPrompts(
  administrator: boolean,
  env: Readonly<Record<string, string | undefined>>,
): ProvisioningPrompts {
  const t = messages(env);
  return {
    email: `${t.askEmail} `,
    name: `${t.askName} `,
    password: `${t[administrator ? "askPassword" : "askInitialPassword"]} `,
    confirmation: `${t.askConfirmation} `,
    explain: (problem) => t[problem],
  };
}
export function formatProvisioningFailure(
  error: unknown,
  administrator: boolean,
  env: Readonly<Record<string, string | undefined>>,
) {
  const t = messages(env),
    failure = provisioningFailure(error);
  // Even a malformed failure cannot inject arbitrary text into the output.
  const problems = failure.problems.map((problem) =>
    Object.hasOwn(t, problem) ? t[problem] : t.unavailable,
  );
  return [
    t[administrator ? "adminFailure" : "userFailure"],
    ...new Set(problems.map((message) => `- ${message}`)),
  ].join("\n");
}
export function formatProvisioningSuccess(
  result: { userId: string; tenantId: string | null },
  administrator: boolean,
  env: Readonly<Record<string, string | undefined>>,
) {
  const t = messages(env);
  return t[administrator ? "adminSuccess" : "userSuccess"]
    .replaceAll("{userId}", () => result.userId)
    .replaceAll("{tenantId}", () => result.tenantId ?? "");
}
