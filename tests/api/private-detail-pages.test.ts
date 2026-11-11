import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET as assetPage } from "@/app/api/investments/assets/[id]/page/route";
import { GET as reconciliationPage } from "@/app/api/reconciliations/[id]/page/route";
import { GET as reportPage } from "@/app/api/reports/versions/[id]/page/route";
import { GET as sharingPage } from "@/app/api/sharing/[id]/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";
import { todayInBrazil } from "@/lib/brazil-date";

const req = (path: string, cookie?: string) =>
  new Request(`http://vintilha.test${path}`, {
    headers: cookie ? { cookie } : {},
  });
const context = (id = "synthetic-id") => ({ params: Promise.resolve({ id }) });

beforeEach(() => application.mockReset());

describe("private detail page APIs", () => {
  it("authorizes each page and returns tenant-scoped no-store projections", async () => {
    const authorize = vi.fn(async (cookie?: string) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { actorId: cookie, tenantId: cookie };
    });
    const version = vi.fn(async (cookie?: string) => ({
      id: `version-${cookie}`,
      version: 1,
      type: "summary" as const,
      from: "2026-11-01",
      to: "2026-11-10",
      number: 1,
      generatedAt: "2026-11-10T12:00:00.000Z",
      origin: "manual" as const,
      document: {
        type: "summary" as const,
        from: "2026-11-01",
        to: "2026-11-10",
        currency: "BRL" as const,
        basis: "cash",
        accountNames: [],
        generatedAt: "2026-11-10T12:00:00.000Z",
        sections: [],
        limitations: [],
      },
    }));
    const closings = vi.fn(async () => []);
    const overview = vi.fn(async (cookie?: string) => ({
      balances: [],
      obligations: [],
      expenses: [
        {
          id: `sharing-${cookie}`,
          description: "Divisão sintética",
          date: "2026-11-10",
          paidBy: "owner",
          method: "equal",
          total: "40.00",
          disbursed: "40.00",
          myShare: "20.00",
          people: ["owner", "Pessoa sintética"],
          shares: { owner: "20.00", "Pessoa sintética": "20.00" },
          open: [{ person: "Pessoa sintética", amount: "20.00" }],
          settlements: [],
          entryId: null,
        },
      ],
    }));
    const list = vi.fn(async () => [
      {
        id: "account-synthetic",
        nickname: "Conta sintética",
        currency: "BRL" as const,
        institutionId: "bb",
        archived: false,
        type: "checking" as const,
      },
    ]);
    const reconciliation = vi.fn(async (cookie?: string) => ({
      id: "synthetic-id",
      accountId: "account-synthetic",
      from: "2026-11-01",
      to: "2026-11-10",
      statementBalance: "100.00",
      calculated: "100.00",
      difference: "0.00",
      status: "open" as const,
      version: 1,
      note: "",
      limitation: null,
      referenceDate: null,
      pendingCount: 0,
      canClose: true,
      adjustmentEntryId: null,
      entryIds: [`entry-${cookie}`],
      movements: [{ id: "movement-synthetic" }],
    }));
    const query = vi.fn(async () => ({
      filters: {},
      entries: [
        {
          id: "entry-visible",
          accountId: "account-synthetic",
          kind: "expense",
          amount: "10.00",
          currency: "BRL",
          date: "2026-11-02",
          description: "Despesa sintética",
          payee: "Loja sintética",
          destinationAccountId: null,
          categoryId: null,
          tagIds: [],
          status: "posted",
          direction: null,
          destinationDate: null,
          destinationAmount: null,
          destinationCurrency: null,
          splits: [],
          cardPayment: null,
          reconciliationId: "reconciliation-synthetic",
          history: [{ version: 0, details: { amount: "999.00" } }],
          origin: {
            type: "import",
            connectionId: "synthetic-connection-reference",
            resourceId: "synthetic-resource-reference",
            externalId: "synthetic-external-reference",
            original: { description: "Original sintético" },
          },
          mergedEnd: { id: "synthetic-merged-reference" },
          mergedFrom: { amount: "888.00" },
        },
      ],
      evidence: [],
      pending: [],
      unconverted: [],
      totals: null,
      accountNames: [],
    }));
    const labels = vi.fn(async () => [
      {
        id: "unused-category-synthetic",
        name: "Categoria disponível para novo lançamento",
        type: "category" as const,
        icon: "home" as const,
        parentId: null,
        version: 1,
      },
    ]);
    const asset = vi.fn(async (cookie?: string) => ({
      asset: {
        id: `asset-${cookie}`,
        name: "Ativo sintético",
        ticker: "SINT3",
        assetClass: "stock" as const,
        listed: true,
        currency: "BRL" as const,
        version: 1,
        archived: false,
        connectionReference: "synthetic-external-reference",
        connectionOperations: [
          { externalId: "synthetic-operation-reference", operationId: "op" },
        ],
      },
      declarations: [
        {
          id: "declaration-synthetic",
          assetId: `asset-${cookie}`,
          accountId: "account-synthetic",
          effectiveDate: "2026-11-01",
          quantity: "1",
          costTotal: "10.00",
          cause: "initial" as const,
          note: "",
          version: 1,
          registeredAt: "2026-11-01T12:00:00.000Z",
          difference: null,
          externalId: "synthetic-declaration-reference",
          history: [{ version: 0, quantity: "0" }],
        },
      ],
      quotes: [],
      incomes: [],
    }));
    const operations = vi.fn(async () => []);
    const events = vi.fn(async () => []);
    const portfolio = vi.fn(async () => ({ date: "2026-11-10", holdings: [] }));
    const status = vi.fn(async () => ({
      configured: false,
      source: "synthetic",
    }));
    application.mockResolvedValue({
      access: { authorize },
      reports: { version, closings },
      sharing: { overview },
      accounts: { list },
      reconciliations: { get: reconciliation },
      ledger: { query, labels },
      investments: { asset, operations, events, portfolio },
      investmentMarket: { status },
    });

    const handlers = [
      (cookie?: string) =>
        reportPage(
          req("/api/reports/versions/synthetic-id/page", cookie),
          context(),
        ),
      (cookie?: string) =>
        sharingPage(
          req("/api/sharing/synthetic-id/page", cookie),
          context(`sharing-${cookie ?? "synthetic-id"}`),
        ),
      (cookie?: string) =>
        reconciliationPage(
          req("/api/reconciliations/synthetic-id/page", cookie),
          context(),
        ),
      (cookie?: string) =>
        assetPage(
          req("/api/investments/assets/synthetic-id/page", cookie),
          context(),
        ),
    ];
    for (const [index, handler] of handlers.entries()) {
      const anonymous = await handler();
      expect(anonymous.status).toBe(401);
      const response = await handler("synthetic-tenant-a");
      expect(
        response.status,
        `handler ${index}: ${await response.clone().text()}`,
      ).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
    const report = await (
      await handlers[0]!
    )("synthetic-tenant-b").then((r) => r.json());
    const split = await (
      await handlers[1]!
    )("synthetic-tenant-b").then((r) => r.json());
    const reconciliationResult = await (
      await handlers[2]!
    )("synthetic-tenant-b").then((r) => r.json());
    const assetResult = await (
      await handlers[3]!
    )("synthetic-tenant-b").then((r) => r.json());
    expect(report.version.id).toBe("version-synthetic-tenant-b");
    expect(split.expense.id).toBe("sharing-synthetic-tenant-b");
    expect(assetResult.view.asset.id).toBe("asset-synthetic-tenant-b");
    expect(assetResult.operations).toEqual([]);
    expect(assetResult.view.asset).not.toHaveProperty("connectionReference");
    expect(assetResult.view.declarations[0]).not.toHaveProperty("history");
    expect(assetResult.view.declarations[0]).not.toHaveProperty("externalId");
    expect(reconciliationResult.result.entries[0]).not.toHaveProperty(
      "history",
    );
    expect(reconciliationResult.result.entries[0]).not.toHaveProperty("origin");
    expect(reconciliationResult.result.entries[0]).not.toHaveProperty(
      "mergedEnd",
    );
    expect(reconciliationResult.result.entries[0]).not.toHaveProperty(
      "mergedFrom",
    );
    expect(reconciliationResult.today).toBe(todayInBrazil());
    expect(reconciliationResult.labels).toEqual([
      {
        id: "unused-category-synthetic",
        name: "Categoria disponível para novo lançamento",
        type: "category",
        icon: "home",
        parentId: null,
      },
    ]);
    expect(overview).toHaveBeenCalledWith("synthetic-tenant-b");
  });

  it("limits the displayed report copy while retaining the total row count", async () => {
    const authorize = vi.fn(async () => ({ tenantId: "synthetic-tenant" }));
    const rows = Array.from({ length: 250 }, (_, index) => [
      { kind: "text", value: `Linha sintética ${index}` },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      reports: {
        version: async () => ({
          id: "report-synthetic",
          version: 1,
          type: "summary",
          from: "2026-11-01",
          to: "2026-11-10",
          number: 1,
          generatedAt: "2026-11-10T12:00:00.000Z",
          origin: "manual",
          document: {
            type: "summary",
            from: "2026-11-01",
            to: "2026-11-10",
            currency: "BRL",
            basis: "cash",
            accountNames: [],
            generatedAt: "2026-11-10T12:00:00.000Z",
            sections: [{ key: "synthetic", columns: ["name"], rows }],
            limitations: [],
          },
        }),
      },
    });
    const response = await reportPage(
      req("/api/reports/versions/report-synthetic/page", "synthetic-session"),
      context("report-synthetic"),
    );
    const body = await response.json();
    expect(body.version.document.sections[0].rows).toHaveLength(200);
    expect(body.totalRows.synthetic).toBe(250);
  });

  it("keeps reconciliation collections capped and includes their full count", async () => {
    const authorize = vi.fn(async () => ({ tenantId: "synthetic-tenant" }));
    const entries = Array.from({ length: 57 }, (_, index) => ({
      id: `entry-${index}`,
      accountId: "account-synthetic",
      destinationAccountId: null,
      categoryId: null,
      tagIds: [],
    }));
    application.mockResolvedValue({
      access: { authorize },
      reconciliations: {
        get: async () => ({
          id: "reconciliation-synthetic",
          accountId: "account-synthetic",
          from: "2026-11-01",
          to: "2026-11-10",
          entryIds: ["saved-1", "saved-2"],
          movements: ["movement-1"],
        }),
      },
      accounts: {
        list: async () => [
          {
            id: "account-synthetic",
            nickname: "Conta sintética",
            currency: "BRL",
            institutionId: "bb",
          },
        ],
      },
      ledger: {
        labels: async () => [],
        query: async () => ({
          entries,
          evidence: [],
          pending: [],
          unconverted: [],
          filters: {},
          totals: null,
          accountNames: [],
        }),
      },
    });
    const response = await reconciliationPage(
      req("/api/reconciliations/synthetic-id/page", "synthetic-session"),
      context(),
    );
    const body = await response.json();
    expect(body.item.entryCount).toBe(2);
    expect(body.item.movementCount).toBe(1);
    expect(body.result.entries).toHaveLength(50);
    expect(body.result.entryCount).toBe(57);
  });
});
