import { bootstrapDevelopmentDatabase } from "../src/adapters/postgres/bootstrap-development";
import { bootstrapDevelopmentStorage } from "../src/adapters/storage/development";
import { checkDevelopment } from "../src/bootstrap/check-development";

try {
  const action = process.argv[2];
  if (action === "database") await bootstrapDevelopmentDatabase(process.env);
  else if (action === "storage") await bootstrapDevelopmentStorage(process.env);
  else if (action === "check") await checkDevelopment(process.env);
  else throw new Error();
  console.log(
    `Development ${action} ready. No credentials or private data logged.`,
  );
} catch {
  console.error(
    "Development operation failed. Verify service health and private configuration; existing credentials and keys were not replaced.",
  );
  process.exitCode = 1;
}
