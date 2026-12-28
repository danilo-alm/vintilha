import { describe, expect, it, vi } from "vitest";
import {
  Administration,
  destination,
  type AccountSession,
  type AdministrationRepository,
  type SessionAccess,
} from "@/modules/administration/application/administration";
import {
  readinessOf,
  type ServiceCheck,
} from "@/modules/administration/application/platform";
import {
  actionsIn,
  auditActions,
  auditCategories,
  auditCategory,
  auditCsv,
  type AuditEvent,
} from "@/modules/administration/domain/audit";
import { ApplicationFailure } from "@/modules/access/application/access";

const participant: AccountSession = {
  userId: "00000000-0000-4000-8000-000000000001",
  role: "participant",
  blocked: false,
  mustChangePassword: true,
  sessionId: "session",
};
function setup() {
  const access: SessionAccess = {
    identity: vi.fn().mockResolvedValue(participant),
    administrator: vi
      .fn()
      .mockRejectedValue(new ApplicationFailure("forbidden")),
  };
  const repository: AdministrationRepository = {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    changePassword: vi.fn(),
    overview: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    audit: vi.fn(),
    emailPanel: vi.fn(),
    emailCommand: vi.fn(),
  };
  return {
    access,
    repository,
    service: new Administration(access, repository),
  };
}
const deletion = {
  password: "Synthetic administrator password",
  confirmation: "person@synthetic.invalid",
};
const administrator: AccountSession = {
  ...participant,
  role: "administrator",
  mustChangePassword: false,
};
function asAdministrator(
  platform?: ConstructorParameters<typeof Administration>[2],
) {
  const context = setup();
  vi.mocked(context.access.administrator).mockResolvedValue(administrator);
  return {
    ...context,
    service: new Administration(
      context.access,
      context.repository,
      platform,
      () => "2026-11-04T12:00:00.000Z",
    ),
  };
}
const event = (id: number): AuditEvent => ({
  id: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
  actorId: participant.userId,
  targetId: participant.userId,
  action: "participant.blocked",
  occurredAt: `2026-11-04T12:00:${String(id).padStart(2, "0")}.000Z`,
  actorName: "Pessoa sintética",
  targetName: null,
});
describe("administration console use cases", () => {
  it.each([
    ["an unknown action", { action: "delete" }],
    [
      "a role through an edit",
      {
        action: "edit",
        name: "A",
        email: "a@b.invalid",
        role: "administrator",
      },
    ],
    ["a blank name", { action: "edit", name: "   ", email: "a@b.invalid" }],
    [
      "a malformed e-mail",
      { action: "edit", name: "A", email: "not-an-email" },
    ],
    ["fields on a revocation", { action: "revokeSessions", all: true }],
  ])("rejects %s", async (_, input) => {
    const { service, repository } = asAdministrator();
    await expect(
      service.update("cookie", participant.userId, input),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(repository.update).not.toHaveBeenCalled();
  });
  it("normalizes an edit before it reaches the repository", async () => {
    const { service, repository } = asAdministrator();
    await service.update("cookie", participant.userId, {
      action: "edit",
      name: "  Pessoa  ",
      email: "PESSOA@Synthetic.invalid",
    });
    expect(repository.update).toHaveBeenCalledExactlyOnceWith(
      administrator,
      participant.userId,
      { action: "edit", name: "Pessoa", email: "pessoa@synthetic.invalid" },
    );
  });
  it.each([
    ["no password", { confirmation: deletion.confirmation }],
    ["no confirmation", { password: deletion.password }],
    ["a malformed confirmation", { ...deletion, confirmation: "person" }],
    ["extra fields", { ...deletion, force: true }],
  ])("refuses a deletion with %s", async (_, input) => {
    const { service, repository } = asAdministrator();
    await expect(
      service.delete("cookie", participant.userId, input),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(repository.delete).not.toHaveBeenCalled();
  });
  it("refuses a deletion by an identifier that is not one", async () => {
    const { service, repository } = asAdministrator();
    await expect(
      service.delete("cookie", "not-a-uuid", deletion),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(repository.delete).not.toHaveBeenCalled();
  });
  it("erases the tenant's objects only after the account is gone", async () => {
    const order: string[] = [];
    const erase = vi.fn(async () => void order.push("objects"));
    const { service, repository } = asAdministrator({
      probes: [],
      facts: null,
      objects: { erase },
    });
    vi.mocked(repository.delete).mockImplementation(async () => {
      order.push("account");
      return { tenantId: "tenant" };
    });
    await expect(
      service.delete("cookie", participant.userId, deletion),
    ).resolves.toEqual({ objectCleanupPending: false });
    expect(order).toEqual(["account", "objects"]);
    expect(erase).toHaveBeenCalledExactlyOnceWith("tenant");
  });
  it("leaves the objects alone when the deletion fails", async () => {
    const erase = vi.fn();
    const { service, repository } = asAdministrator({
      probes: [],
      facts: null,
      objects: { erase },
    });
    vi.mocked(repository.delete).mockRejectedValue(
      new ApplicationFailure("forbidden"),
    );
    await expect(
      service.delete("cookie", participant.userId, deletion),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(erase).not.toHaveBeenCalled();
  });
  it("reports pending cleanup instead of failing an account already deleted", async () => {
    const { service, repository } = asAdministrator({
      probes: [],
      facts: null,
      objects: {
        erase: async () => {
          throw new Error("synthetic storage failure");
        },
      },
    });
    vi.mocked(repository.delete).mockResolvedValue({ tenantId: "tenant" });
    await expect(
      service.delete("cookie", participant.userId, deletion),
    ).resolves.toEqual({ objectCleanupPending: true });
  });
  it("pages the trail with an opaque cursor taken from the last row shown", async () => {
    const { service, repository } = asAdministrator();
    vi.mocked(repository.audit).mockResolvedValue([
      event(3),
      event(2),
      event(1),
    ]);
    const page = await service.audit("cookie", { limit: "2" });
    expect(page.events.map((v) => v.id)).toEqual([event(3).id, event(2).id]);
    expect(repository.audit).toHaveBeenCalledWith(administrator, {
      limit: 3,
      actions: undefined,
      account: undefined,
      from: undefined,
      to: undefined,
      cursor: undefined,
    });
    vi.mocked(repository.audit).mockResolvedValue([event(1)]);
    const rest = await service.audit("cookie", {
      limit: "2",
      cursor: page.nextCursor,
    });
    expect(rest.nextCursor).toBeNull();
    expect(vi.mocked(repository.audit).mock.lastCall?.[1].cursor).toEqual({
      occurredAt: event(2).occurredAt,
      id: event(2).id,
    });
  });
  it("expands a category into its closed list of actions", async () => {
    const { service, repository } = asAdministrator();
    vi.mocked(repository.audit).mockResolvedValue([]);
    await service.audit("cookie", { category: "access" });
    expect(vi.mocked(repository.audit).mock.lastCall?.[1].actions).toEqual([
      "password.changed",
      "session.started",
    ]);
    await service.audit("cookie", {
      category: "access",
      action: "participant.deleted",
    });
    expect(vi.mocked(repository.audit).mock.lastCall?.[1].actions).toEqual([]);
  });
  it.each([
    ["an unknown action", { action: "participant.impersonated" }],
    ["an unknown category", { category: "financial" }],
    ["an account that is not an id", { account: "person@synthetic.invalid" }],
    ["a malformed date", { from: "04/11/2026" }],
    ["an inverted period", { from: "2026-11-04", to: "2026-11-01" }],
    ["a limit above the page size", { limit: "101" }],
    ["a forged cursor", { cursor: "bm90LWEtY3Vyc29y" }],
    ["an unexpected filter", { actorEmail: "person@synthetic.invalid" }],
  ])("refuses a trail query with %s", async (_, input) => {
    const { service, repository } = asAdministrator();
    await expect(service.audit("cookie", input)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(repository.audit).not.toHaveBeenCalled();
  });
  it("exports the whole selection or refuses, never a silently cut trail", async () => {
    const { service, repository } = asAdministrator();
    vi.mocked(repository.audit).mockResolvedValue([event(1)]);
    await expect(
      service.auditExport("cookie", { cursor: undefined }),
    ).resolves.toEqual([event(1)]);
    expect(vi.mocked(repository.audit).mock.lastCall?.[1].limit).toBe(5001);
    vi.mocked(repository.audit).mockResolvedValue(
      Array.from({ length: 5001 }, () => event(1)),
    );
    await expect(service.auditExport("cookie", {})).rejects.toMatchObject({
      code: "capacity",
    });
  });
  it("asks every probe in the request, keeping their order", async () => {
    const check = (id: ServiceCheck["id"]): ServiceCheck => ({
      id,
      group: "infrastructure",
      state: "operational",
      provider: "Synthetic",
      latencyMs: 1,
      failure: null,
      configuration: [],
    });
    const { service } = asAdministrator({
      probes: [
        { check: async () => check("database") },
        { check: async () => check("market-data") },
      ],
      facts: null,
      objects: null,
    });
    await expect(service.status("cookie")).resolves.toEqual({
      checkedAt: "2026-11-04T12:00:00.000Z",
      services: [check("database"), check("market-data")],
    });
  });
  it("tells the production blockers apart from what is really in place", async () => {
    const facts = {
      version: "0.1.0",
      environment: "development",
      runtime: "Node.js 26",
      startedAt: "2026-11-04T11:00:00.000Z",
      keyProvider: "local" as const,
    };
    const { service } = asAdministrator({
      probes: [],
      facts,
      objects: null,
    });
    const operations = await service.operations("cookie");
    const stateOf = (id: string) =>
      operations.readiness.find((item) => item.id === id)?.state;
    expect(operations).toMatchObject(facts);
    expect(stateOf("runtime-isolation")).toBe("done");
    for (const id of ["key-management", "backup-restore", "job-worker"])
      expect(stateOf(id)).toBe("pending");
    expect(
      readinessOf({ ...facts, keyProvider: "gcp-kms" }).find(
        (item) => item.id === "key-management",
      )?.state,
    ).toBe("done");
    await expect(
      asAdministrator().service.operations("cookie"),
    ).rejects.toMatchObject({ code: "serviceUnavailable" });
  });
});
describe("audit vocabulary", () => {
  it("files every action under one category", () => {
    expect(auditCategories.flatMap(actionsIn).toSorted()).toEqual(
      [...auditActions].toSorted(),
    );
    expect(auditCategory("participant.deleted")).toBe("accounts");
    expect(auditCategory("participant.blocked")).toBe("security");
    expect(auditCategory("session.started")).toBe("access");
  });
  it("exports only ids, dates and enumerations, leaving names out", () => {
    expect(auditCsv([{ ...event(1), targetName: "Pessoa" }])).toBe(
      "occurred_at,action,category,actor_id,target_id\r\n" +
        `${event(1).occurredAt},participant.blocked,security,${participant.userId},${participant.userId}`,
    );
  });
});
describe("administration application boundaries", () => {
  it("routes the persistent account policy without granting a financial workspace to the administrator", () => {
    expect(destination(participant)).toBe("/change-password");
    expect(destination({ ...participant, mustChangePassword: false })).toBe(
      "/app",
    );
    expect(
      destination({
        ...participant,
        role: "administrator",
        mustChangePassword: false,
      }),
    ).toBe("/admin");
    expect(destination({ ...participant, role: "administrator" })).toBe(
      "/change-password",
    );
  });
  it("rejects unauthorized calls before using the administration repository", async () => {
    const { service, repository } = setup();
    for (const call of [
      () => service.list("cookie"),
      () => service.create("cookie", {}),
      () => service.update("cookie", participant.userId, { action: "block" }),
      () => service.overview("cookie"),
      () => service.get("cookie", participant.userId),
      () => service.delete("cookie", participant.userId, deletion),
      () => service.audit("cookie", {}),
      () => service.auditExport("cookie", {}),
      () => service.status("cookie"),
      () => service.operations("cookie"),
    ])
      await expect(call()).rejects.toMatchObject({ code: "forbidden" });
    for (const method of [
      repository.list,
      repository.create,
      repository.update,
      repository.overview,
      repository.get,
      repository.delete,
      repository.audit,
    ])
      expect(method).not.toHaveBeenCalled();
  });
  it("rejects role/policy injection and passwords outside the shared policy", async () => {
    const { service, access, repository } = setup();
    vi.mocked(access.administrator).mockResolvedValue({
      ...participant,
      role: "administrator",
      mustChangePassword: false,
    });
    for (const input of [
      {
        email: "synthetic@example.invalid",
        name: "Synthetic",
        password: "short",
      },
      {
        email: "synthetic@example.invalid",
        name: "Synthetic",
        password: "Synthetic password 2026!",
        role: "administrator",
      },
      {
        email: "synthetic@example.invalid",
        name: "Synthetic",
        password: "Synthetic password 2026!",
        mustChangePassword: false,
      },
    ])
      await expect(service.create("cookie", input)).rejects.toMatchObject({
        code: "invalid",
      });
    await expect(
      service.update("cookie", participant.userId, { action: "delete" }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });
  it("permits password change with a pending session but never accepts an identical password", async () => {
    const { service, repository } = setup();
    await expect(
      service.changePassword("cookie", {
        currentPassword: "Synthetic same password",
        newPassword: "Synthetic same password",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(repository.changePassword).not.toHaveBeenCalled();
    const input = {
      currentPassword: "Synthetic initial password",
      newPassword: "Synthetic chosen password",
    };
    await service.changePassword("cookie", input);
    expect(repository.changePassword).toHaveBeenCalledExactlyOnceWith(
      participant,
      input,
    );
  });
});

describe("e-mail operations", () => {
  const administrator = {
    userId: "11111111-1111-4111-8111-111111111111",
    sessionId: "session",
    role: "administrator" as const,
    blocked: false,
    mustChangePassword: false,
  };
  it("is closed to anyone but the administrator", async () => {
    const { service, repository } = setup();
    await expect(service.emailPanel("c")).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      service.emailCommand("c", { action: "pause" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(repository.emailPanel).not.toHaveBeenCalled();
    expect(repository.emailCommand).not.toHaveBeenCalled();
  });
  it.each(["pause", "resume", "retryFailed"] as const)(
    "passes %s on and reports how much changed",
    async (action) => {
      const { service, repository, access } = setup();
      vi.mocked(access.administrator).mockResolvedValue(administrator);
      vi.mocked(repository.emailCommand).mockResolvedValue(2);
      await expect(service.emailCommand("c", { action })).resolves.toEqual({
        changed: 2,
      });
      expect(repository.emailCommand).toHaveBeenCalledWith(
        administrator,
        action,
      );
    },
  );
  it.each([
    [{ action: "send" }],
    [{ action: "pause", extra: true }],
    [{ action: "retryFailed", ids: ["x"] }],
    [{}],
  ])("refuses %j before reaching the repository", async (input) => {
    const { service, repository, access } = setup();
    vi.mocked(access.administrator).mockResolvedValue(administrator);
    await expect(service.emailCommand("c", input)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(repository.emailCommand).not.toHaveBeenCalled();
  });
});
