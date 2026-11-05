import { assertRuntimeIsolation } from "./bootstrap/runtime-config";

export function register() {
  // This also protects the public-only production image. It does not enable
  // persistence, authenticate a user or claim to verify database role grants.
  assertRuntimeIsolation(process.env);
}
