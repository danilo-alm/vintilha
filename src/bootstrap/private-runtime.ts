type RuntimeEnvironment = Readonly<Record<string, string | undefined>>;

/** Production may start private services only in the explicitly marked synthetic homologation stack. */
export function isProductionHomologation(
  env: RuntimeEnvironment = process.env,
) {
  return (
    env.NODE_ENV === "production" &&
    env.VINTILHA_HOMOLOGATION === "true" &&
    env.VINTILHA_SYNTHETIC_DATABASE === "true"
  );
}

/** Development and explicit synthetic homologation may run private application services. */
export function privateRuntimeAllowed(env: RuntimeEnvironment = process.env) {
  return env.NODE_ENV !== "production" || isProductionHomologation(env);
}
