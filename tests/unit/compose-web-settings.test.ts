import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** A setting the container never receives looks applied and is not: "closed" must close. */
describe("settings that reach the web container", () => {
  it.each(["compose.yaml", "compose.homolog.yaml", "compose.production.yaml"])(
    "%s passes sign-up and limits through",
    (file) => {
      const web = readFileSync(file, "utf8").match(
        /^ {2}web:\n(?:(?: {3,}.*| *)\n)+/mu,
      )?.[0];
      for (const name of [
        "REGISTRATION",
        "REQUEST_LIMITS",
        "CLIENT_ADDRESS_HEADER",
      ])
        expect(web).toContain(`${name}: \${${name}:-}`);
    },
  );
});
