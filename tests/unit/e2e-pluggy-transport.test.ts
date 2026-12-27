import { describe, expect, it, vi } from "vitest";
import { pluggyTransport } from "../../scripts/e2e-pluggy-transport.mjs";

const origin = "http://127.0.0.1:3123";
describe("closed E2E provider transport", () => {
  it("sends what goes to Pluggy to the double, and leaves the rest alone", async () => {
    const base = vi.fn(async () => new Response("{}"));
    const send = pluggyTransport(origin, base);
    const init = { method: "GET" };
    await send("https://api.pluggy.ai/accounts?itemId=1", init);
    await send("http://127.0.0.1:9000/quotes", init);
    expect(base.mock.calls).toEqual([
      ["http://127.0.0.1:3123/accounts?itemId=1", init],
      ["http://127.0.0.1:9000/quotes", init],
    ]);
  });
  it.each([
    "https://api.pluggy.ai",
    "http://localhost:3123",
    "http://127.0.0.1:3123/path",
    "http://user:password@127.0.0.1:3123",
    "http://127.0.0.1:3123/?url=https://evil.invalid",
  ])("rejects any non-loopback-only origin: %s", (target) => {
    expect(() => pluggyTransport(target)).toThrow("Invalid test provider");
  });
});
