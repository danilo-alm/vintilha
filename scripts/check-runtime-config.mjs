import {
  ConfigurationFailure,
  databaseConfiguration,
  keyProviderConfiguration,
} from "../src/bootstrap/runtime-config.ts";

const kind = process.argv[2];
if (!["web", "worker", "migrations", "maintenance"].includes(kind)) {
  console.error(
    "Usage: npm run check:runtime -- web|worker|migrations|maintenance",
  );
  process.exitCode = 1;
} else {
  try {
    const { source } = databaseConfiguration(kind, process.env);
    if (kind === "web" || kind === "worker")
      keyProviderConfiguration(process.env);
    console.log(
      `Configuration syntax valid: ${kind} (${source}). No connection tested; private production data remains blocked.`,
    );
  } catch (error) {
    console.error(
      error instanceof ConfigurationFailure
        ? error.message
        : "Configuration check failed",
    );
    process.exitCode = 1;
  }
}
