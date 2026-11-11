import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/imports/[id]/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string, query = "status=duplicate&fixed=3") =>
  new Request(
    `http://vintilha.test/api/imports/synthetic-batch/page?${query}`,
    {
      headers: cookie ? { cookie } : {},
    },
  );
const context = { params: Promise.resolve({ id: "synthetic-batch" }) };

beforeEach(() => application.mockReset());

describe("GET /api/imports/[id]/page", () => {
  it("authorizes the batch and returns selected rows with a minimal destination", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
    });
    const get = vi.fn(async () => ({
      id: "synthetic-batch",
      version: 4,
      target: { type: "account", id: "synthetic-account" },
      format: "csv",
      fileName: "extrato-sintetico.csv",
      recordedAt: "2026-11-11T12:00:00.000Z",
      options: { mapping: { date: 0, description: 1, amount: 2 } },
      counts: { imported: 1, duplicate: 1, skipped: 0, rejected: 1 },
      rows: [
        {
          line: 2,
          raw: ["2026-11-01", "Compra já lançada", "-10.00"],
          date: "2026-11-01",
          amount: "-10.00",
          description: "Compra já lançada",
          payee: "Loja sintética",
          fingerprint: "private-fingerprint",
          status: "duplicate",
          reason: "alreadyImported",
          recordId: "synthetic-entry",
        },
        {
          line: 3,
          raw: ["2026-11-02", "Compra rejeitada", "-3.40"],
          date: null,
          amount: null,
          description: "Compra rejeitada",
          payee: "",
          fingerprint: null,
          status: "rejected",
          reason: "invalidAmount",
          recordId: null,
        },
      ],
    }));
    const accounts = vi.fn(async () => [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        currency: "BRL",
        institutionId: "bb",
        archived: false,
        version: 8,
      },
      {
        id: "synthetic-other",
        nickname: "Conta não relacionada",
        currency: "USD",
        institutionId: null,
        archived: false,
        version: 9,
      },
    ]);
    const cards = vi.fn(async () => []);
    application.mockResolvedValue({
      access: { authorize },
      imports: { get },
      accounts: { list: accounts },
      cards: { list: cards },
    });

    expect((await GET(request(), context)).status).toBe(401);
    expect(get).not.toHaveBeenCalled();

    const response = await GET(request("synthetic-session=abc"), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      batch: {
        id: "synthetic-batch",
        target: { type: "account", id: "synthetic-account" },
        format: "csv",
        fileName: "extrato-sintetico.csv",
        recordedAt: "2026-11-11T12:00:00.000Z",
        counts: { imported: 1, duplicate: 1, skipped: 0, rejected: 1 },
        lines: [
          {
            line: 2,
            date: "2026-11-01",
            amount: "-10.00",
            description: "Compra já lançada",
            payee: "Loja sintética",
            recordId: "synthetic-entry",
            status: "duplicate",
          },
        ],
        lineCount: 1,
        rejected: [
          {
            line: 3,
            raw: ["2026-11-02", "Compra rejeitada", "-3.40"],
            reason: "invalidAmount",
            date: "",
            amount: "-3.40",
            description: "Compra rejeitada",
          },
        ],
        status: "duplicate",
        fixed: 3,
        cycle: null,
      },
      target: {
        id: "synthetic-account",
        nickname: "Conta sintética",
        currency: "BRL",
        institutionId: "bb",
      },
      lineLimit: 500,
    });
    expect(get).toHaveBeenCalledWith(
      "synthetic-session=abc",
      "synthetic-batch",
    );
    expect(accounts).toHaveBeenCalledWith("synthetic-session=abc");
    expect(cards).not.toHaveBeenCalled();
  });
});
