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

describe("report PDF preparation", () => {
  it.each([
    {
      locale: "pt-BR" as Locale,
      prepare: "Preparar PDF",
      preparing: "Preparando PDF…",
      download: "Baixar PDF",
      ready: "PDF pronto para baixar.",
    },
    {
      locale: "en" as Locale,
      prepare: "Prepare PDF",
      preparing: "Preparing PDF…",
      download: "Download PDF",
      ready: "PDF ready to download.",
    },
  ])(
    "prepares and downloads in $locale without opening a popup",
    async ({ locale, prepare, preparing, download, ready }) => {
      vi.useFakeTimers();
      const fetch = stubFetch(
        jsonResponse({ id: "file", status: "pending" }, 202),
        jsonResponse({ id: "file", status: "processing" }),
        jsonResponse({ id: "file", status: "ready" }),
      );
      renderUi(<PdfDownload versionId="report-version" />, { locale });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: prepare }));
      });
      expect(sentBody(fetch)).toEqual({ locale });
      expect(fetch.mock.calls[0]![0]).toBe(
        "/api/reports/versions/report-version/pdf",
      );
      expect(screen.getByRole("button", { name: preparing })).toBeDisabled();
      expect(screen.getByRole("status")).toHaveTextContent(preparing);
      expect(screen.queryByRole("link", { name: download })).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(fetch.mock.calls[1]![0]).toBe(
        `/api/reports/versions/report-version/pdf/status?locale=${locale}`,
      );
      expect(fetch.mock.calls[1]![1]?.cache).toBe("no-store");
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
      expect(fetch).toHaveBeenCalledTimes(3);
    },
  );

  it("reuses an already prepared PDF without polling", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(jsonResponse({ id: "file", status: "ready" }));
    renderUi(<PdfDownload versionId="report-version" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    expect(screen.getByRole("link", { name: "Baixar PDF" })).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("offers a focused, sanitized error and lets the user retry", async () => {
    const fetch = stubFetch(
      jsonResponse({ error: "private diagnostic must not appear" }, 503),
      jsonResponse({ id: "file", status: "ready" }),
    );
    renderUi(<PdfDownload versionId="report-version" />);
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
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("stops on a failed worker result instead of polling forever", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(
      jsonResponse({ id: "file", status: "pending" }, 202),
      jsonResponse({ id: "file", status: "failed" }),
    );
    renderUi(<PdfDownload versionId="report-version" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível preparar o PDF.",
    );
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("cancels polling when the action is unmounted", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(jsonResponse({ id: "file", status: "pending" }));
    const { unmount } = renderUi(<PdfDownload versionId="report-version" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    });
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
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
    fireEvent.click(screen.getByRole("button", { name: "Preparar PDF" }));
    const signal = fetch.mock.calls[0]![1]?.signal;
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("stops automatic checks after a long wait and offers another check", async () => {
    vi.useFakeTimers();
    stubFetch(jsonResponse({ id: "file", status: "pending" }));
    renderUi(<PdfDownload versionId="report-version" />);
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
      screen.getByRole("button", { name: "Tentar PDF novamente" }),
    ).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
