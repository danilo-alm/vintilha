/** Operational failures contain only fixed codes, never input or vendor errors. */
export type ProvisioningProblem =
  | "emptyInput"
  | "invalidJson"
  | "inputTooLarge"
  | "inputRead"
  | "inputObject"
  | "unknownFields"
  | "emailInvalid"
  | "nameInvalid"
  | "passwordRequired"
  | "passwordTooShort"
  | "passwordTooLong"
  | "environmentDisabled"
  | "databaseConfiguration"
  | "indexConfiguration"
  | "installationConfiguration"
  | "providerConfiguration"
  | "keyConfiguration"
  | "configuration"
  | "operationalIdentity"
  | "administratorExists"
  | "emailExists"
  | "databaseUnavailable"
  | "databaseAuthentication"
  | "databasePermissions"
  | "schemaOutdated"
  | "protectionUnavailable"
  | "dockerUnavailable"
  | "unavailable";

export class ProvisioningFailure extends Error {
  constructor(readonly problems: readonly ProvisioningProblem[]) {
    super("Access provisioning failed");
    this.name = "ProvisioningFailure";
  }
}
