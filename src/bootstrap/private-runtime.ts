type RuntimeEnvironment = Readonly<Record<string, string | undefined>>;

/** The synthetic stack that runs production builds: open sign-up, and limits it may switch off. */
export function isProductionHomologation(
  env: RuntimeEnvironment = process.env,
) {
  return (
    env.NODE_ENV === "production" &&
    env.VINTILHA_HOMOLOGATION === "true" &&
    env.VINTILHA_SYNTHETIC_DATABASE === "true"
  );
}
