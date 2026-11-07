import { ConfigurationFailure } from "./runtime-config";
type Environment = Readonly<Record<string, string | undefined>>;
/** Real-data operation has no enable switch until operational/recovery acceptance. */
export function openFinanceConfiguration(env: Environment = process.env) {
  const mode = env.POLP_MODE ?? "sandbox";
  if (mode !== "sandbox" && mode !== "production")
    throw new ConfigurationFailure(["POLP_MODE"]);
  if (mode === "production") throw new ConfigurationFailure(["POLP_MODE"]);
  const clientId = env.POLP_SANDBOX_CLIENT_ID?.trim();
  const clientSecret = env.POLP_SANDBOX_CLIENT_SECRET?.trim();
  return {
    mode,
    clientId: clientId || null,
    clientSecret: clientSecret || null,
  } as const;
}
