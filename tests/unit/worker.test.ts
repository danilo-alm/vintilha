import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { WorkerAccess } from "@/modules/jobs/application/access";
import { ApplicationFailure } from "@/modules/access/application/access";
import { JobQueueProbe } from "@/adapters/jobs/probe";
import { ChromiumPdfRenderer, pdfHtml } from "@/adapters/pdf/chromium";
import { formatWorkerPdf } from "@/adapters/pdf/report-document";
import {
  ReportFiles,
  type ReportFile,
} from "@/modules/reports/application/files";
import type {
  PdfDocument,
  ReportVersion,
} from "@/modules/reports/application/reports";

const owner = { tenantId: randomUUID(), actorId: randomUUID() };
const pdf: PdfDocument = {
  title: "Relatório sintético",
  meta: ["Base sintética"],
  sections: [{ title: "Valores", columns: ["Valor"], rows: [["123,45"]] }],
  footer: "Vintilha",
  emptyLabel: "Vazio",
};
const version: ReportVersion = {
  id: randomUUID(),
  version: 1,
  number: 1,
  type: "summary",
  from: "2026-10-01",
  to: "2026-10-31",
  generatedAt: "2026-11-01T12:00:00Z",
  origin: "manual",
  document: {
    type: "summary",
    from: "2026-10-01",
    to: "2026-10-31",
    generatedAt: "2026-11-01T12:00:00Z",
    currency: "BRL",
    basis: "cash",
    accountNames: [],
    sections: [
      {
        key: "totals",
        columns: ["metric", "amount"],
        rows: [
          [
            { kind: "text", value: "income" },
            { kind: "money", value: "123.45" },
          ],
        ],
      },
    ],
    limitations: [],
  },
};
const failure = (code: string) => expect.objectContaining({ code });

describe("task-bound service authorization", () => {
  it("issues distinct grants with only the handler's capabilities", async () => {
    const eligibility = { verify: vi.fn(async () => {}) };
    const access = new WorkerAccess(owner, "reports.pdf", eligibility);
    const context = await access.authorize(undefined, "reports:read");
    expect(context).toEqual(owner);
    expect(Object.isFrozen(context)).toBe(true);
    await access.verify(context, "reports:read");
    await expect(access.verify(context, "reports:write")).rejects.toEqual(
      failure("forbidden"),
    );
    await expect(access.verify({ ...context }, "reports:read")).rejects.toEqual(
      failure("forbidden"),
    );
    await expect(
      access.authorize("cookie=synthetic", "reports:read"),
    ).rejects.toEqual(failure("forbidden"));
    await expect(access.authorize(undefined, "ledger:write")).rejects.toEqual(
      failure("forbidden"),
    );
  });
  it("revalidates an issued context after revocation and cannot move it to another task", async () => {
    const eligibility = { verify: vi.fn(async () => {}) };
    const access = new WorkerAccess(
      owner,
      "notifications.refresh",
      eligibility,
    );
    const context = await access.authorize(undefined, "notifications:write");
    await expect(
      new WorkerAccess(owner, "reports.refresh", eligibility).verify(
        context,
        "notifications:write",
      ),
    ).rejects.toEqual(failure("forbidden"));
    eligibility.verify.mockRejectedValue(new ApplicationFailure("forbidden"));
    await expect(access.verify(context, "notifications:write")).rejects.toEqual(
      failure("forbidden"),
    );
  });
});

function setup() {
  const file: ReportFile = {
    id: randomUUID(),
    reportId: version.id,
    locale: "pt-BR",
    status: "pending",
    objectId: null,
  };
  const claim = { file, attemptId: randomUUID() };
  const access = { authorize: vi.fn(async () => owner) };
  const repository = {
    request: vi.fn(async () => file),
    find: vi.fn(async (): Promise<ReportFile | null> => file),
    pending: vi.fn(async () => [file.id]),
    claim: vi.fn(async () => claim as typeof claim | null),
    publish: vi.fn(
      async (
        _context: unknown,
        _claim: unknown,
        upload: () => Promise<void>,
      ) => {
        await upload();
        file.status = "ready";
        file.objectId = claim.attemptId;
        return true;
      },
    ),
    fail: vi.fn(async () => {}),
    recoverPublication: vi.fn(
      async (
        _context: unknown,
        _claim: unknown,
        discard: () => Promise<void>,
      ) => {
        if (file.status === "ready" && file.objectId === claim.attemptId)
          return true;
        await discard();
        return false;
      },
    ),
  };
  const reports = { version: vi.fn(async () => version) };
  const storage = {
    put: vi.fn(async () => {}),
    get: vi.fn(async () => new Uint8Array([8, 9])),
    delete: vi.fn(async () => {}),
  };
  const cipher = {
    seal: vi.fn(async () => new Uint8Array([8, 9])),
    open: vi.fn(async () => new Uint8Array([37, 80, 68, 70])),
  };
  const renderer = {
    render: vi.fn(async () => new Uint8Array([37, 80, 68, 70])),
  };
  const format = vi.fn(() => pdf);
  const service = new ReportFiles(
    access,
    repository,
    reports,
    storage,
    cipher,
    renderer,
    format,
  );
  return {
    file,
    claim,
    access,
    repository,
    reports,
    storage,
    cipher,
    renderer,
    format,
    service,
  };
}
describe("persistent PDF requests", () => {
  it("authorizes the version and preserves locale on request", async () => {
    const s = setup();
    expect(
      await s.service.request("synthetic", version.id, { locale: "pt-BR" }),
    ).toBe(s.file);
    expect(s.reports.version).toHaveBeenCalledWith("synthetic", version.id);
    expect(s.repository.request).toHaveBeenCalledWith(
      owner,
      version.id,
      "pt-BR",
    );
    expect(s.access.authorize).toHaveBeenCalledWith(
      "synthetic",
      "reports:write",
    );
  });
  it.each([{ locale: "fr" }, { locale: "en", tenantId: owner.tenantId }, null])(
    "rejects invalid request %j",
    async (input) => {
      const s = setup();
      await expect(
        s.service.request(undefined, version.id, input),
      ).rejects.toEqual(failure("invalid"));
      expect(s.repository.request).not.toHaveBeenCalled();
    },
  );
  it("never requests an inaccessible version", async () => {
    const s = setup();
    s.reports.version.mockRejectedValue(new ApplicationFailure("notFound"));
    await expect(
      s.service.request(undefined, version.id, { locale: "en" }),
    ).rejects.toEqual(failure("notFound"));
    expect(s.repository.request).not.toHaveBeenCalled();
  });
  it("reports a missing request and validates status locale", async () => {
    const s = setup();
    s.repository.find.mockResolvedValue(null);
    expect(await s.service.status("synthetic", version.id, "en")).toEqual({
      id: null,
      status: "missing",
    });
    await expect(
      s.service.status(undefined, version.id, "invalid"),
    ).rejects.toEqual(failure("invalid"));
    s.repository.find.mockResolvedValue(s.file);
    expect(await s.service.status(undefined, version.id, "pt-BR")).toBe(s.file);
  });
  it("refuses unavailable storage before queueing", async () => {
    const s = setup();
    const service = new ReportFiles(
      s.access,
      s.repository,
      s.reports,
      null,
      s.cipher,
    );
    await expect(
      service.request(undefined, version.id, { locale: "en" }),
    ).rejects.toEqual(failure("serviceUnavailable"));
    expect(s.repository.request).not.toHaveBeenCalled();
  });
  it("downloads only a ready object after version authorization and authenticated decryption", async () => {
    const s = setup();
    await expect(
      s.service.download("synthetic", version.id, "pt-BR"),
    ).rejects.toEqual(failure("conflict"));
    expect(s.storage.get).not.toHaveBeenCalled();
    s.repository.find.mockResolvedValueOnce(null);
    await expect(
      s.service.download(undefined, version.id, "pt-BR"),
    ).rejects.toEqual(failure("conflict"));
    s.file.status = "ready";
    s.file.objectId = s.claim.attemptId;
    const result = await s.service.download("synthetic", version.id, "pt-BR");
    expect(result.bytes).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(result.name).toBe("vintilha-summary-2026-10-01-v1-pt-BR.pdf");
    expect(s.storage.get).toHaveBeenCalledWith(
      `tenants/${owner.tenantId}/reports/${s.file.id}/${s.claim.attemptId}`,
    );
    expect(s.cipher.open).toHaveBeenCalledWith(
      owner,
      s.file.id,
      new Uint8Array([8, 9]),
    );
  });
  it("discovers requests and skips an already claimed or ready file", async () => {
    const s = setup();
    expect(await s.service.pending()).toEqual([s.file.id]);
    s.repository.claim.mockResolvedValue(null);
    await s.service.generate(s.file.id);
    expect(s.renderer.render).not.toHaveBeenCalled();
  });
  it("renders the saved version, seals bytes and publishes only protected content", async () => {
    const s = setup();
    await s.service.generate(s.file.id);
    expect(s.format).toHaveBeenCalledWith(version, "pt-BR");
    expect(s.renderer.render).toHaveBeenCalledWith(pdf);
    expect(s.storage.put).toHaveBeenCalledWith(
      `tenants/${owner.tenantId}/reports/${s.file.id}/${s.claim.attemptId}`,
      new Uint8Array([8, 9]),
      "application/octet-stream",
    );
    expect(s.file.status).toBe("ready");
    expect(s.repository.fail).not.toHaveBeenCalled();
  });
  it("does not publish when another attempt replaced the claim", async () => {
    const s = setup();
    s.repository.publish.mockResolvedValue(false);
    await s.service.generate(s.file.id);
    expect(s.storage.put).not.toHaveBeenCalled();
  });
  it("sanitizes renderer failures and makes the request retryable", async () => {
    const s = setup();
    s.renderer.render.mockRejectedValue(new Error("private 123.45"));
    await expect(s.service.generate(s.file.id)).rejects.toThrow(
      "Report generation failed",
    );
    expect(s.repository.fail).toHaveBeenCalledWith(owner, s.claim);
    expect(s.storage.put).not.toHaveBeenCalled();
  });
  it("cleans an upload when publication rolls back, even after revocation", async () => {
    const s = setup();
    s.repository.publish.mockImplementation(
      async (_context, _claim, upload) => {
        await upload();
        throw new Error("revoked");
      },
    );
    s.repository.fail.mockRejectedValue(new Error("tenant gone"));
    await expect(s.service.generate(s.file.id)).rejects.toThrow(
      "Report generation failed",
    );
    expect(s.storage.delete).toHaveBeenCalledWith(
      `tenants/${owner.tenantId}/reports/${s.file.id}/${s.claim.attemptId}`,
    );
  });
  it("retains ciphertext when the publication outcome cannot be established", async () => {
    const s = setup();
    s.repository.publish.mockImplementation(
      async (_context, _claim, upload) => {
        await upload();
        throw new Error("connection lost");
      },
    );
    s.repository.recoverPublication.mockRejectedValue(
      new Error("database unavailable"),
    );
    await expect(s.service.generate(s.file.id)).rejects.toThrow(
      "Report generation failed",
    );
    expect(s.storage.delete).not.toHaveBeenCalled();
  });
  it("keeps the web process from rendering PDFs", async () => {
    const s = setup();
    const service = new ReportFiles(
      s.access,
      s.repository,
      s.reports,
      s.storage,
      s.cipher,
    );
    await expect(service.generate(s.file.id)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    expect(s.repository.claim).not.toHaveBeenCalled();
  });
});
describe("worker health and PDF output", () => {
  it.each([true, false])("requires a healthy consumer: %s", async (healthy) => {
    const probe = new JobQueueProbe({
      query: vi.fn(async () => ({ rows: [{ healthy }] })),
    } as never);
    expect(await probe.check()).toMatchObject({
      id: "job-queue",
      state: healthy ? "operational" : "unavailable",
    });
  });
  it("does not leak database errors", async () => {
    const probe = new JobQueueProbe({
      query: vi.fn(async () => {
        throw new Error("secret DSN");
      }),
    } as never);
    const result = await probe.check();
    expect(result.failure).toBe("unreachable");
    expect(JSON.stringify(result)).not.toContain("secret");
  });
  it("escapes every user text and formats with real catalogs for each language", () => {
    const document = {
      ...pdf,
      title: '<img src="http://private">',
      sections: [{ title: "<script>", columns: ["&"], rows: [] }],
    };
    const html = pdfHtml(document);
    expect(html).not.toContain('<img src="http://private">');
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Vazio");
    expect(formatWorkerPdf(version, "en").sections[0]!.rows[0]).toEqual([
      "Income",
      "R$123.45",
    ]);
    expect(
      formatWorkerPdf(version, "pt-BR").sections[0]!.rows[0]![1],
    ).toContain("123,45");
  });
  it("rejects oversized documents before starting a browser", async () => {
    await expect(
      new ChromiumPdfRenderer().render({
        ...pdf,
        sections: [
          {
            title: "Size",
            columns: [],
            rows: Array.from({ length: 10001 }, () => []),
          },
        ],
      }),
    ).rejects.toThrow("Report size exceeded");
    await expect(
      new ChromiumPdfRenderer().render({
        ...pdf,
        title: "a".repeat(6 * 1024 * 1024),
      }),
    ).rejects.toThrow("Report size exceeded");
  });
});
