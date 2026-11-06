import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MarketIneligibleNote,
  MarketPanel,
  RecordMarketQuotesButton,
} from "@/modules/investments/components/market-panel";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

// Synthetic, identified data only: "SINT3" / "Empresa Sintética" do not exist on any exchange.
const assetId = "00000000-0000-4000-8000-0000000000a1";
const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const found = (overrides: Record<string, unknown> = {}) => ({
  assetId,
  source: "brapi",
  configured: true,
  eligible: true,
  symbol: "SINT3",
  today: "2026-11-05",
  quote: {
    status: "found",
    source: "brapi",
    quote: {
      symbol: "SINT3",
      name: "Empresa Sintética S.A.",
      currency: "BRL",
      price: "32.45",
      previousClose: "32",
      changePercent: "1.4062",
      // 17:07 in São Paulo.
      marketTime: "2026-11-05T20:07:00.000Z",
    },
    fetchedAt: minutesAgo(5),
    stale: false,
    failure: null,
  },
  history: {
    status: "found",
    source: "brapi",
    prices: [
      { date: "2026-08-05", close: "28.1", adjustedClose: null },
      { date: "2026-09-10", close: "26.75", adjustedClose: null },
      { date: "2026-10-20", close: "34.9", adjustedClose: null },
      { date: "2026-11-04", close: "32", adjustedClose: null },
    ],
    checkedAt: minutesAgo(60),
    stale: false,
    failure: null,
  },
  candidate: {
    date: "2026-11-05",
    nature: "close",
    price: "32.45",
    existing: null,
  },
  ...overrides,
});
const recorded = {
  items: [{ assetId, outcome: "recorded", date: "2026-11-05", failure: null }],
  counts: { recorded: 1, kept: 0, notFound: 0, unavailable: 0 },
};
const existing = {
  date: "2026-11-05",
  nature: "close",
  price: "32.45",
  existing: { price: "31.9", source: "manual", nature: "manual" },
};

const panel = (name = "Preço de mercado") =>
  screen.findByRole("region", { name });
const renderPanel = (options: Parameters<typeof renderUi>[1] = {}) =>
  renderUi(<MarketPanel assetId={assetId} source="brapi" />, options);

describe("MarketPanel", () => {
  it("shows a skeleton while the market answers, without blocking", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    renderPanel();
    const loading = await screen.findByRole("status");
    expect(loading).toHaveTextContent("Carregando dados de mercado");
    expect(loading).toHaveAttribute("aria-busy", "true");
  });

  it("reads the asset's market view after mount", async () => {
    const spy = stubFetch(jsonResponse(found()));
    renderPanel();
    await screen.findByText("SINT3");
    expect(String(spy.mock.calls[0]![0])).toBe(
      `/api/investments/assets/${assetId}/market`,
    );
  });

  it("presents the delayed price with source, change and times (pt-BR)", async () => {
    stubFetch(jsonResponse(found()));
    renderPanel();
    const region = await panel();
    await within(region).findByText("SINT3");
    expect(region).toHaveTextContent("Empresa Sintética S.A.");
    expect(region).toHaveTextContent("fonte brapi");
    expect(within(region).getByText("Atrasado")).toBeInTheDocument();
    expect(region).toHaveTextContent(/R\$\s?32,45/u);
    expect(region).toHaveTextContent("+1,41%");
    expect(region).toHaveTextContent(/Preço de 05\/11\/2026,? 17:07/u);
    expect(region).toHaveTextContent("consultado há 5 minutos");
    expect(region).toHaveTextContent(
      "Fechamentos diários · 05/08/2026 – 04/11/2026",
    );
    // Text summary of the chart: first, last, low and high closes.
    expect(region).toHaveTextContent(/Primeiro · 05\/08\s*R\$\s?28,10/u);
    expect(region).toHaveTextContent(/Último · 04\/11\s*R\$\s?32,00/u);
    expect(region).toHaveTextContent(/Mínimo · 10\/09\s*R\$\s?26,75/u);
    expect(region).toHaveTextContent(/Máximo · 20\/10\s*R\$\s?34,90/u);
    expect(
      within(region).getByRole("button", {
        name: "Registrar como cotação de 05/11/2026",
      }),
    ).toBeEnabled();
    expect(region).toHaveTextContent(
      "Entra em Cotações como fechamento, fonte brapi.",
    );
    expect(within(region).queryByText("Desatualizado")).toBeNull();
  });

  it("presents the same reading in English", async () => {
    stubFetch(jsonResponse(found()));
    renderPanel({ locale: "en" });
    const region = await panel("Market price");
    await within(region).findByText("SINT3");
    expect(region).toHaveTextContent("source brapi");
    expect(within(region).getByText("Delayed")).toBeInTheDocument();
    expect(region).toHaveTextContent(/R\$\s?32\.45/u);
    expect(region).toHaveTextContent(/Price as of 11\/5\/26,? 5:07\s?PM/u);
    expect(region).toHaveTextContent("checked 5 minutes ago");
    expect(
      within(region).getByRole("button", {
        name: "Record as 11/05/2026 quote",
      }),
    ).toBeInTheDocument();
  });

  it("hides prices, change and the chart in privacy mode", async () => {
    stubFetch(jsonResponse(found()));
    renderPanel({ hidden: true });
    const region = await panel();
    await within(region).findByText("SINT3");
    expect(region).not.toHaveTextContent("32,45");
    expect(region).not.toHaveTextContent("1,41");
    expect(region).not.toHaveTextContent("28,10");
    expect(region).toHaveTextContent("••••");
    expect(region.querySelector("[data-chart-graphic]")).toBeNull();
    // Identity and dates stay readable.
    expect(region).toHaveTextContent("05/08/2026 – 04/11/2026");
  });

  it("marks a stored price as out of date with the closed reason", async () => {
    const view = found();
    stubFetch(
      jsonResponse({
        ...view,
        quote: { ...view.quote, stale: true, failure: "rate-limited" },
      }),
    );
    renderPanel();
    const region = await panel();
    expect(await within(region).findByText("Desatualizado")).toBeVisible();
    expect(region).toHaveTextContent(
      "Mostrando o último preço guardado: limite de consultas do provedor; tente mais tarde.",
    );
    expect(region).toHaveTextContent(/R\$\s?32,45/u);
  });

  it("says the source has no data for the ticker, with a neutral zero and the next step (en)", async () => {
    stubFetch(
      jsonResponse(
        found({
          quote: {
            status: "not-found",
            source: "brapi",
            checkedAt: minutesAgo(1),
          },
          history: {
            status: "not-found",
            source: "brapi",
            checkedAt: minutesAgo(1),
          },
          candidate: null,
        }),
      ),
    );
    const { container } = renderPanel({ locale: "en" });
    const region = await panel("Market price");
    expect(
      await within(region).findByText(
        "brapi has no data for SINT3. Check the ticker under Edit asset.",
      ),
    ).toBeInTheDocument();
    expect(container.querySelector("[data-zero-state]")).toHaveTextContent(
      /R\$\s?0\.00/u,
    );
    expect(region).toHaveTextContent(
      "The source has no daily closes for SINT3.",
    );
    expect(region).toHaveTextContent("To record a quote now, use Add quote.");
    expect(
      within(region).queryByRole("button", { name: /Record/u }),
    ).toBeNull();
    expect(region).not.toHaveTextContent(/unavailable|no data available/iu);
  });

  it("explains an unavailable provider with its reason and a next step", async () => {
    stubFetch(
      jsonResponse(
        found({
          quote: { status: "unavailable", source: "brapi", failure: "timeout" },
          history: {
            status: "unavailable",
            source: "brapi",
            failure: "timeout",
          },
          candidate: null,
        }),
      ),
    );
    renderPanel();
    const region = await panel();
    expect(
      await within(region).findByText(
        "Não foi possível consultar o preço: o provedor demorou a responder; tente mais tarde. Você pode adicionar a cotação manualmente.",
      ),
    ).toBeInTheDocument();
    expect(region).toHaveTextContent(
      "Não foi possível consultar o histórico: o provedor demorou a responder; tente mais tarde.",
    );
    expect(region).not.toHaveTextContent(/Indisponível|Sem dados/u);
  });

  it("offers a retry when the market view cannot be read", async () => {
    const spy = stubFetch(
      jsonResponse({ error: "unavailable" }, 503),
      jsonResponse(found()),
    );
    renderPanel();
    const region = await panel();
    expect(await within(region).findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar os dados de mercado.",
    );
    await userEvent.click(
      within(region).getByRole("button", { name: "Tentar de novo" }),
    );
    expect(await within(region).findByText("SINT3")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("gives an ineligible asset a quiet note with the next step", async () => {
    stubFetch(
      jsonResponse({
        assetId,
        source: "brapi",
        configured: true,
        eligible: false,
        reason: "no-ticker",
      }),
    );
    renderPanel();
    const region = await panel();
    expect(
      await within(region).findByText(
        "Adicione o ticker em Editar ativo para ver o preço de mercado.",
      ),
    ).toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: /Registrar/u })).toBe(
      null,
    );
  });

  it("records the market price as the person's quote and refreshes", async () => {
    let answer!: (response: Response) => void;
    const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST")
        return new Promise<Response>((resolve) => {
          answer = resolve;
        });
      void input;
      return jsonResponse(
        spy.mock.calls.length > 1 ? found({ candidate: existing }) : found(),
      );
    });
    vi.stubGlobal("fetch", spy);
    renderPanel();
    const region = await panel();
    const button = await within(region).findByRole("button", {
      name: "Registrar como cotação de 05/11/2026",
    });
    await userEvent.click(button);
    const pending = within(region).getByRole("button", {
      name: "Registrando…",
    });
    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute("aria-busy", "true");
    const [url, init] = spy.mock.calls[1]!;
    expect(String(url)).toBe("/api/investments/market-quotes");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ assetIds: [assetId] });
    answer(jsonResponse(recorded));
    const result = await within(region).findByText(
      "Cotação de 05/11/2026 registrada.",
    );
    expect(navigation.router.refresh).toHaveBeenCalledTimes(1);
    // The view is read again: the recorded day now shows as the person's own quote.
    expect(
      await within(region).findByText(/Você já tem cotação de 05\/11\/2026/u),
    ).toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: /Registrar/u })).toBe(
      null,
    );
    await waitFor(() => expect(result).toHaveFocus());
  });

  it("shows the failure and keeps the action when recording fails", async () => {
    stubFetch(
      jsonResponse(found()),
      jsonResponse({ error: "serviceUnavailable" }, 503),
    );
    renderPanel();
    const region = await panel();
    await userEvent.click(
      await within(region).findByRole("button", {
        name: "Registrar como cotação de 05/11/2026",
      }),
    );
    const alert = await within(region).findByRole("alert");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(navigation.router.refresh).not.toHaveBeenCalled();
    expect(
      within(region).getByRole("button", {
        name: "Registrar como cotação de 05/11/2026",
      }),
    ).toBeEnabled();
  });

  it("keeps the person's quote for the day and offers no action", async () => {
    stubFetch(jsonResponse(found({ candidate: existing })));
    renderPanel();
    const region = await panel();
    const note = await within(region).findByText(
      /Você já tem cotação de 05\/11\/2026 \(manual\), que é mantida:/u,
    );
    expect(note).toHaveTextContent(/R\$\s?31,90\s·\smanual/u);
    expect(within(region).queryByRole("button", { name: /Registrar/u })).toBe(
      null,
    );
  });

  it("shows no record action for an archived asset", async () => {
    stubFetch(jsonResponse(found()));
    renderUi(
      <MarketPanel assetId={assetId} source="brapi" recordable={false} />,
    );
    const region = await panel();
    await within(region).findByText("SINT3");
    expect(within(region).queryByRole("button", { name: /Registrar/u })).toBe(
      null,
    );
  });
});

describe("MarketIneligibleNote", () => {
  it.each([
    ["not-listed", /Ativo fora de bolsa não tem preço público/u],
    ["crypto", /Criptoativos não têm preço nesta fonte de mercado/u],
  ] as const)("explains %s with the next step", (reason, text) => {
    renderUi(<MarketIneligibleNote reason={reason} />);
    expect(screen.getByRole("note")).toHaveTextContent(text);
  });
});

describe("RecordMarketQuotesButton", () => {
  it("records every eligible holding and summarizes the outcome (en)", async () => {
    const spy = stubFetch(
      jsonResponse({
        items: [],
        counts: { recorded: 2, kept: 1, notFound: 0, unavailable: 1 },
      }),
    );
    renderUi(<RecordMarketQuotesButton source="brapi" />, { locale: "en" });
    await userEvent.click(
      screen.getByRole("button", { name: "Record market quotes" }),
    );
    expect(String(spy.mock.calls[0]![0])).toBe(
      "/api/investments/market-quotes",
    );
    expect(spy.mock.calls[0]![1]!.method).toBe("POST");
    expect(sentBody(spy)).toEqual({});
    expect(
      await screen.findByText("2 recorded · 1 kept · 1 failed"),
    ).toHaveAttribute("aria-live", "polite");
    expect(navigation.router.refresh).toHaveBeenCalledTimes(1);
  });

  it("says when there was nothing to look up (pt-BR)", async () => {
    stubFetch(
      jsonResponse({
        items: [],
        counts: { recorded: 0, kept: 0, notFound: 0, unavailable: 0 },
      }),
    );
    renderUi(<RecordMarketQuotesButton source="brapi" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Registrar cotações de mercado" }),
    );
    expect(
      await screen.findByText(
        "Nenhum ativo listado com posição para consultar.",
      ),
    ).toBeInTheDocument();
  });

  it("uses Portuguese plurals in the summary", async () => {
    stubFetch(
      jsonResponse({
        items: [],
        counts: { recorded: 1, kept: 2, notFound: 3, unavailable: 0 },
      }),
    );
    renderUi(<RecordMarketQuotesButton source="brapi" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Registrar cotações de mercado" }),
    );
    expect(
      await screen.findByText(
        "1 registrada · 2 mantidas · 3 sem preço na fonte",
      ),
    ).toBeInTheDocument();
  });

  it("reports a failure without refreshing", async () => {
    stubFetch(jsonResponse({ error: "serviceUnavailable" }, 503));
    renderUi(<RecordMarketQuotesButton source="brapi" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Registrar cotações de mercado" }),
    );
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(navigation.router.refresh).not.toHaveBeenCalled();
  });
});
