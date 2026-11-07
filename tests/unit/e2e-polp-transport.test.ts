import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { injectPolpTestTransport } from "../../scripts/e2e-polp-transport.mjs";
const origin = "http://127.0.0.1:3123";
describe("closed E2E provider transport", () => {
  it.each([
    "const connector = new PolpOpenFinanceConnector(config.mode, config, transport);",
    "const connector = new PolpOpenFinanceConnector(\n  config.mode,\n  config,\n  transport,\n);",
  ])("injects into both compact and formatted code", (source) => {
    const result = injectPolpTestTransport(source, origin);
    expect(result).toContain(
      'fetch("http://127.0.0.1:3123" + url.pathname + url.search, init)',
    );
    expect(result).toContain('url.origin !== "https://api.polp.com.br"');
    expect(result).not.toContain("config, transport");
  });
  it("matches the actual checked-out composition and fails on an unknown or ambiguous shape", () => {
    const source = readFileSync("src/bootstrap/open-finance.ts", "utf8");
    expect(injectPolpTestTransport(source, origin)).toContain(
      'fetch("http://127.0.0.1:3123"',
    );
    expect(() =>
      injectPolpTestTransport("const connector = fetch", origin),
    ).toThrow("Test provider injection unavailable");
    expect(() => injectPolpTestTransport(source + source, origin)).toThrow(
      "Test provider injection unavailable",
    );
  });
  it.each([
    "https://api.polp.com.br",
    "http://localhost:3123",
    "http://127.0.0.1:3123/path",
    "http://user:password@127.0.0.1:3123",
    "http://127.0.0.1:3123/?url=https://evil.invalid",
  ])("rejects any non-loopback-only origin: %s", (target) => {
    expect(() => injectPolpTestTransport("", target)).toThrow(
      "Invalid test provider",
    );
  });
});
