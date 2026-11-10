import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PdfDownload } from "@/modules/reports/components/pdf-download";
import {
  jsonResponse,
  renderUi,
  sentBody,
  stubFetch,
  type Locale,
} from "./render";

afterEach(() => vi.useRealTimers());

const missing = () => jsonResponse({ id: null, status: "missing" });

async function openReport(locale?: Locale) {
  return act(async () =>
    renderUi(<PdfDownload versionId="report-version" />, { locale }),
  );
}

describe("report PDF preparation", () => {
  it.each([
    {
      locale: "pt-BR" as Locale,
      prepare: "Preparar PDF",
      preparing: "Preparando PDF…",
      download: "Baixar PDF",
      ready: "PDF pronto para baixar.",
      background: "Você pode sair desta página.",
    },
    {
      locale: "en" as Locale,
      prepare: "Prepare PDF",
      preparing: "Preparing PDF…",
      download: "Download PDF",
      ready: "PDF ready to download.",
      background: "You can leave this page.",
    },
  ])(
    "prepares and downloads in $locale without opening a popup",
    async ({ locale, prepare, preparing, download, ready, background }) => {
      vi.useFakeTimers();
      const fetch = stubFetch(
        missing(),
        jsonResponse({ id: "file", status: "pending" }, 202),
        jsonResponse({ id: "file", status: "processing" }),
        jsonResponse({ id: "file", status: "ready" }),
      );
      await openReport(locale);

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: prepare }));
      });
      expect(sentBody(fetch, 1)).toEqual({ locale });
      expect(fetch.mock.calls[1]![0]).toBe(
        "/api/reports/versions/report-version/pdf",
      );
      expect(screen.getByRole("button", { name: preparing })).toBeDisabled();
      expect(screen.getByRole("status")).toHaveTextContent(background);
      expect(screen.queryByRole("link", { name: download })).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(fetch.mock.calls[2]![0]).toBe(
        `/api/reports/versions/report-version/pdf/status?locale=${locale}`,
      );
      expect(fetch.mock.calls[2]![1]?.cache).toBe("no-store");
      expect(screen.getByRole("link", { name: download })).toHaveAttribute(
        "href",
        `/api/reports/versions/report-version/pdf?locale=${locale}`,
      );
      expect(screen.getByRole("link", { name: download })).toHaveAttribute(
        "download",
      );
      expect(screen.getByRole("status")).toHaveTextContent(ready);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(fetch).toHaveBeenCalledTimes(4);
    },
  );

  it("shows an already prepared PDF on return without requesting generation", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(jsonResponse({ id: "file", status: "ready" }));
    await act(async () => {
      renderUi(<PdfDownload versionId="report-version" />);
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/reports/versions/report-version/pdf/status?locale=pt-BR",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the PDF language from the notification link", async () => {
    const fetch = stubFetch(jsonResponse({ id: "file", status: "ready" }));
    await act(async () => {
      renderUi(<PdfDownload versionId="report-version" fileLocale="en" />, {
        locale: "pt-BR",
      });
    });
    expect(fetch.mock.calls[0]![0]).toContain("/status?locale=en");
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toHaveAttribute(
      "href",
      "/api/reports/versions/report-version/pdf?locale=en",
    );
  });

  it("offers to prepare again when a ready PDF expires on the open page", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(
      jsonResponse({
        id: "file",
        status: "ready",
        expiresAt: new Date(Date.now() + 5000).toISOString(),
      }),
      missing(),
    );
    await openReport();
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByRole("button", { name: "Preparar PDF" })).toBeEnabled();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("offers a focused, sanitized error and lets the user retry", async () => {
    const fetch = stubFetch(
      missing(),
      jsonResponse({ error: "private diagnostic must not appear" }, 503),
      jsonResponse({ id: "file", status: "ready" }),
    );
    await openReport();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível preparar o PDF. Tente novamente.",
    );
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.queryByText(/private diagnostic/)).toBeNull();
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Tentar PDF novamente" }),
      );
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("stops on a failed worker result instead of polling forever", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(
      missing(),
      jsonResponse({ id: "file", status: "pending" }, 202),
      jsonResponse({ id: "file", status: "failed" }),
    );
    await openReport();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível preparar o PDF.",
    );
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("cancels polling when the action is unmounted", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(
      missing(),
      jsonResponse({ id: "file", status: "pending" }),
    );
    const { unmount } = await openReport();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("aborts an in-flight request on unmount", async () => {
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        void input;
        void init;
        return new Promise<Response>(() => undefined);
      },
    );
    vi.stubGlobal("fetch", fetch);
    const { unmount } = renderUi(<PdfDownload versionId="report-version" />);
    const signal = fetch.mock.calls[0]![1]?.signal;
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("stops automatic checks after a long wait and offers another check", async () => {
    vi.useFakeTimers();
    stubFetch(missing(), jsonResponse({ id: "file", status: "pending" }));
    await openReport();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120000);
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "O PDF continua em preparo. Você pode consultar novamente.",
    );
    expect(
      screen.getByRole("button", { name: "Consultar estado do PDF" }),
    ).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
