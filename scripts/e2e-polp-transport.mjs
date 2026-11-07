/** Rewrites only the disposable E2E copy. Formatting or bootstrap changes must fail closed. */
export function injectPolpTestTransport(source, origin) {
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
  const constructor =
    /new\s+PolpOpenFinanceConnector\(\s*config\.mode\s*,\s*config\s*,\s*transport\s*,?\s*\)/gu;
  if ([...source.matchAll(constructor)].length !== 1)
    throw new Error("Test provider injection unavailable");
  return source.replace(
    constructor,
    `new PolpOpenFinanceConnector(config.mode, config, (input, init) => { const url = new URL(String(input)); if (url.origin !== "https://api.polp.com.br") throw new Error("Unexpected provider"); return fetch(${JSON.stringify(target.origin)} + url.pathname + url.search, init); })`,
  );
}
