import { prepareDevelopmentKeyVolumes } from "../src/bootstrap/development-keys.ts";

try {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VINTILHA_SYNTHETIC_DATABASE !== "true"
  )
    throw new Error();
  await prepareDevelopmentKeyVolumes("/run/secrets", [
    {
      directory: "/run/vintilha-keys",
      names: ["kek.bin", "identity-index.bin"],
    },
    { directory: "/run/vintilha-worker-keys", names: ["kek.bin"] },
  ]);
  console.log("Development key volume ready; no key was replaced.");
} catch {
  console.error(
    "Development keys unavailable or inconsistent. Restore matching source keys; existing keys were not replaced.",
  );
  process.exitCode = 1;
}
