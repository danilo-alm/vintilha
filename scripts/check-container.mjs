import assert from "node:assert/strict";

const [address, mode] = process.argv.slice(2);
const url = new URL(address);
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname));
assert.ok(["development", "production"].includes(mode));

const root = await fetch(new URL("/", url), { redirect: "manual" });
assert.equal(root.status, 307);
assert.equal(root.headers.get("location"), "/login");
for (const path of ["/login", "/modules"]) {
  const response = await fetch(new URL(path, url));
  assert.equal(response.status, 200, `${path} should be available`);
}
for (const path of [
  "/demo",
  "/demo/accounts",
  "/demo/transactions",
  "/sandbox",
  "/sandbox/accounts",
  "/sandbox/transactions",
  "/api/sandbox/session",
  "/api/sandbox/accounts",
  "/api/sandbox/transactions",
  "/api/sandbox/organization",
  "/api/sandbox/scenarios",
]) {
  const response = await fetch(new URL(path, url), {
    method: path.startsWith("/api/") ? "POST" : "GET",
  });
  assert.equal(response.status, 404, `${path} should be removed`);
}

console.log(
  `${mode} container: login entry available; demo and sandbox removed.`,
);
