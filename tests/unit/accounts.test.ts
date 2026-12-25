import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import type { AccountDetails } from "@/modules/accounts/domain/account";
import { moduleCatalog } from "@/modules/roadmap/catalog";
import { newAccount } from "@/modules/accounts/commands/accounts";

const details: AccountDetails = {
  nickname: "Conta Exemplo",
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
};
function setup() {
  const workspace = new SyntheticWorkspace();
  return {
    workspace,
    accounts: new Accounts(workspace, workspace),
    a: workspace.start().token,
    b: workspace.start().token,
  };
}
describe("authorized synthetic accounts", () => {
  it("isolates lists, known IDs, writes and archives between two tenants", async () => {
    const { accounts, a, b } = setup();
    const account = await accounts.create(a, details);
    await accounts.create(b, { ...details, nickname: "Outro Exemplo" });
    expect(await accounts.list(a)).toEqual([account]);
    expect((await accounts.list(b)).map((item) => item.nickname)).toEqual([
      "Outro Exemplo",
    ]);
    await expect(accounts.get(b, account.id)).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      accounts.update(b, account.id, 1, { ...details, nickname: "Intrusão" }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      accounts.archive(b, account.id, 1, true),
    ).rejects.toMatchObject({ code: "notFound" });
    expect(await accounts.get(a, account.id)).toEqual(account);
    expect(account).not.toHaveProperty("tenantId");
  });
  it("rejects missing/forged sessions and forged repository contexts", async () => {
    const { accounts, workspace } = setup();
    for (const token of [undefined, "invented-token"]) {
      await expect(accounts.list(token)).rejects.toMatchObject({
        code: "unauthenticated",
      });
      await expect(accounts.create(token, details)).rejects.toMatchObject({
        code: "unauthenticated",
      });
    }
    await expect(
      workspace.list({ actorId: "invented", tenantId: "invented" }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
  it("does not allow writes with a read grant or a copied context", async () => {
    const { workspace, a } = setup();
    const context = await workspace.authorize(a, "accounts:read");
    await expect(
      workspace.create(context, newAccount(details)),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(workspace.list({ ...context })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
  it("revocation and expiry also invalidate previously issued grants", async () => {
    let time = 1000;
    const workspace = new SyntheticWorkspace(() => time);
    const token = workspace.start().token;
    const context = await workspace.authorize(token, "accounts:read");
    time += 2 * 60 * 60 * 1000;
    await expect(workspace.list(context)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    const second = workspace.start().token;
    const secondContext = await workspace.authorize(second, "accounts:write");
    workspace.end(second);
    await expect(
      workspace.create(secondContext, newAccount(details)),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });
  it("preserves data across archive/restore and refuses stale concurrent writes", async () => {
    const { accounts, a } = setup();
    const initial = await accounts.create(a, details);
    const changed = await accounts.update(a, initial.id, 1, {
      ...details,
      nickname: "Exemplo Revisado",
      favorite: true,
    });
    await expect(
      accounts.update(a, initial.id, 1, details),
    ).rejects.toMatchObject({ code: "conflict" });
    const archived = await accounts.archive(
      a,
      initial.id,
      changed.version,
      true,
    );
    expect(archived).toMatchObject({
      nickname: "Exemplo Revisado",
      favorite: true,
      archived: true,
    });
    const restored = await accounts.archive(
      a,
      initial.id,
      archived.version,
      false,
    );
    expect(await accounts.list(a)).toEqual([restored]);
    expect(restored).toMatchObject({
      archived: false,
      institutionId: "bb",
      currency: "BRL",
    });
  });
  it("retries account creation once per tenant and preserves later corrections", async () => {
    const { accounts, a, b } = setup();
    const key = randomUUID();
    const [first, repeat] = await Promise.all([
      accounts.create(a, details, key),
      accounts.create(a, details, key),
    ]);
    expect(repeat.id).toBe(first.id);
    expect(await accounts.list(a)).toHaveLength(1);
    const updated = await accounts.update(a, first.id, 1, {
      ...details,
      nickname: "Conta Sintética Corrigida",
      favorite: true,
    });
    expect(await accounts.create(a, details, key)).toEqual(updated);
    const foreign = await accounts.create(
      b,
      { ...details, nickname: "Outro Tenant Sintético" },
      key,
    );
    expect(foreign.id).not.toBe(first.id);
    expect(await accounts.list(b)).toHaveLength(1);
    await expect(
      accounts.create(a, { ...details, nickname: "Dados divergentes" }, key),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await accounts.get(a, first.id)).toEqual(updated);
  });
  it("rejects malformed account request keys without creating a record", async () => {
    const { accounts, a } = setup();
    await expect(
      accounts.create(a, details, "forged-key"),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await accounts.list(a)).toEqual([]);
  });
  it("validates use-case input, rejecting extra scope fields and unsupported values", async () => {
    const { accounts, a } = setup();
    for (const input of [
      { ...details, tenantId: "other" },
      { ...details, currency: "XXX" },
      { ...details, nickname: "  " },
      { ...details, institutionId: "invented" },
    ]) {
      await expect(accounts.create(a, input)).rejects.toMatchObject({
        code: "invalid",
      });
    }
    expect(await accounts.list(a)).toEqual([]);
  });
});
it("keeps RF-01 through RF-30 in the catalog, except what D-73 removed", () => {
  const catalog = new Set<string>(
    moduleCatalog.flatMap((module) => [...module.requirements]),
  );
  for (let n = 1; n <= 30; n++)
    expect(catalog.has(`RF-${String(n).padStart(2, "0")}`)).toBe(
      ![18, 19, 20, 22].includes(n),
    );
});
