import { ConfigurationFailure } from "./runtime-config";
import { isProductionHomologation } from "./private-runtime";
type Environment = Readonly<Record<string, string | undefined>>;
export interface PluggyItem {
  id: string;
  name: string;
}
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;

/** `Nubank:<itemId>,Itaú:<itemId>`. The name is the person's: Pluggy may report one connector for all. */
function pluggyItems(value: string | undefined): PluggyItem[] {
  const items = (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const separator = entry.lastIndexOf(":");
      return {
        name: entry.slice(0, Math.max(separator, 0)).trim(),
        id: entry
          .slice(separator + 1)
          .trim()
          .toLowerCase(),
      };
    });
  if (
    items.some(({ id, name }) => !uuid.test(id) || !name || name.length > 60) ||
    new Set(items.map(({ id }) => id)).size !== items.length
  )
    throw new ConfigurationFailure(["PLUGGY_ITEMS"]);
  return items;
}
/**
 * One provider at a time, chosen on the server; empty turns bank connections off. Each provider and
 * mode reads only its own credentials: nothing falls back to another.
 */
export function openFinanceConfiguration(env: Environment = process.env) {
  const provider = env.OPEN_FINANCE_PROVIDER?.trim() || null;
  if (provider === "pluggy") {
    // Pluggy has real data only, and D-50 keeps development and homologation on made-up data.
    if (env.NODE_ENV !== "production" || isProductionHomologation(env))
      throw new ConfigurationFailure(["OPEN_FINANCE_PROVIDER"]);
    return {
      provider,
      mode: "production",
      clientId: env.PLUGGY_CLIENT_ID?.trim() || null,
      clientSecret: env.PLUGGY_CLIENT_SECRET?.trim() || null,
      items: pluggyItems(env.PLUGGY_ITEMS),
      ownerEmail: env.PLUGGY_OWNER_EMAIL?.trim().toLowerCase() || null,
    } as const;
  }
  if (provider !== null && provider !== "polp")
    throw new ConfigurationFailure(["OPEN_FINANCE_PROVIDER"]);
  const mode = env.POLP_MODE ?? "sandbox";
  if (mode !== "sandbox" && mode !== "production")
    throw new ConfigurationFailure(["POLP_MODE"]);
  if (provider === null)
    return { provider, mode, clientId: null, clientSecret: null } as const;
  const [clientId, clientSecret] =
    mode === "production"
      ? [
          env.POLP_PRODUCTION_CLIENT_ID?.trim(),
          env.POLP_PRODUCTION_CLIENT_SECRET?.trim(),
        ]
      : [
          env.POLP_SANDBOX_CLIENT_ID?.trim(),
          env.POLP_SANDBOX_CLIENT_SECRET?.trim(),
        ];
  // The bank only returns to a public HTTPS address; the provider ignores it on the basic plan.
  const returnUrl =
    mode === "production" && env.APP_URL?.startsWith("https://")
      ? new URL("/app/connections", env.APP_URL).href
      : null;
  return {
    provider,
    mode,
    clientId: clientId || null,
    clientSecret: clientSecret || null,
    returnUrl,
  } as const;
}
