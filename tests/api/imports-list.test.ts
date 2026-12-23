import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { noLimits } from "@/modules/limits/limits";
import { GET } from "@/app/api/imports/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request("http://vintilha.test/api/imports", {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => application.mockReset());

describe("GET /api/imports collection", () => {
  it("requires a session and returns only the destination fields used by the page", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { tenantId: "synthetic" };
    });
    const batches = [
      {
        id: "synthetic-batch",
        version: 4,
        target: { type: "account", id: "synthetic-account" },
        format: "csv",
        fileName: "statement.csv",
        recordedAt: "2026-11-10T12:00:00.000Z",
        options: { delimiter: ";" },
        counts: { imported: 1, duplicate: 0, skipped: 0, rejected: 1 },
        rejected: [
          {
            line: 3,
            raw: ["PRIVATE-SYNTHETIC-DESCRIPTION", "999.99"],
            amount: "999.99",
          },
        ],
      },
      {
        id: "synthetic-card-batch",
        version: 2,
        target: { type: "card", id: "synthetic-card" },
        format: "ofx",
        fileName: "card-statement.ofx",
        recordedAt: "2026-11-09T12:00:00.000Z",
        options: {},
        counts: { imported: 2, duplicate: 0, skipped: 0, rejected: 0 },
        rejected: [],
      },
    ];
    const importsList = vi.fn(async () => batches);
    const accountsList = vi.fn(async () => [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: "bb",
        type: "checking",
        currency: "BRL",
      },
      {
        id: "synthetic-unrelated-account",
        nickname: "Conta não vinculada",
        institutionId: "itau",
      },
    ]);
    const cardsList = vi.fn(async () => [
      {
        id: "synthetic-card",
        nickname: "Cartão sintético",
        institutionId: "nubank",
        last4: "4321",
        connectionReference: "must-not-be-returned",
      },
      {
        id: "synthetic-unrelated-card",
        nickname: "Cartão não vinculado",
        institutionId: "itau",
      },
    ]);
    application.mockResolvedValue({
      limits: noLimits,
      access: { authorize },
      imports: { list: importsList },
      accounts: { list: accountsList },
      cards: { list: cardsList },
    });

    expect((await GET(request())).status).toBe(401);
    expect(importsList).not.toHaveBeenCalled();
    expect(accountsList).not.toHaveBeenCalled();
    expect(cardsList).not.toHaveBeenCalled();

    const response = await GET(request("synthetic-session=abc"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      batches: [
        {
          id: "synthetic-batch",
          target: { type: "account", id: "synthetic-account" },
          format: "csv",
          fileName: "statement.csv",
          recordedAt: "2026-11-10T12:00:00.000Z",
          counts: { imported: 1, duplicate: 0, skipped: 0, rejected: 1 },
        },
        {
          id: "synthetic-card-batch",
          target: { type: "card", id: "synthetic-card" },
          format: "ofx",
          fileName: "card-statement.ofx",
          recordedAt: "2026-11-09T12:00:00.000Z",
          counts: { imported: 2, duplicate: 0, skipped: 0, rejected: 0 },
        },
      ],
      accounts: [
        {
          id: "synthetic-account",
          nickname: "Conta sintética",
          institutionId: "bb",
        },
      ],
      cards: [
        {
          id: "synthetic-card",
          nickname: "Cartão sintético",
          institutionId: "nubank",
        },
      ],
    });
    expect(importsList).toHaveBeenCalledWith("synthetic-session=abc");
    expect(accountsList).toHaveBeenCalledWith("synthetic-session=abc");
    expect(cardsList).toHaveBeenCalledWith("synthetic-session=abc");
  });

  it("does not read destination catalogs when the person has no import batches", async () => {
    const authorize = vi.fn(async () => ({ tenantId: "synthetic" }));
    const importsList = vi.fn(async () => []);
    const accountsList = vi.fn();
    const cardsList = vi.fn();
    application.mockResolvedValue({
      limits: noLimits,
      access: { authorize },
      imports: { list: importsList },
      accounts: { list: accountsList },
      cards: { list: cardsList },
    });

    const response = await GET(request("synthetic-session=abc"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      batches: [],
      accounts: [],
      cards: [],
    });
    expect(importsList).toHaveBeenCalledWith("synthetic-session=abc");
    expect(accountsList).not.toHaveBeenCalled();
    expect(cardsList).not.toHaveBeenCalled();
  });
});
