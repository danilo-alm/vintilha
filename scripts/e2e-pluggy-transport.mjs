/** Test only. Nothing under test may reach the real Pluggy: its address becomes a loopback double. */
export function pluggyTransport(origin, base = globalThis.fetch) {
  const target = new URL(origin);
  if (
    target.protocol !== "http:" ||
    target.hostname !== "127.0.0.1" ||
    target.pathname !== "/" ||
    target.search ||
    target.hash ||
    target.username ||
    target.password
  )
    throw new Error("Invalid test provider");
  return (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    return url.hostname === "api.pluggy.ai"
      ? base(`${target.origin}${url.pathname}${url.search}`, init)
      : base(input, init);
  };
}
// Preloaded with `--import` by the disposable processes of the E2E suite.
if (process.env.VINTILHA_TEST_PLUGGY_ORIGIN)
  globalThis.fetch = pluggyTransport(process.env.VINTILHA_TEST_PLUGGY_ORIGIN);
