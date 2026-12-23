import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  AssetForm,
  OperationForm,
  QuoteForm,
  type QuoteDay,
} from "@/modules/investments/components/investment-forms";
import type { Asset, Quote } from "@/modules/investments/domain/portfolio";
import type { Operation } from "@/modules/investments/domain/performance";
import { jsonResponse, renderUi, type Locale } from "./render";

// Synthetic, identified data only: "SINT3" and "Corretora Sintética" exist nowhere.
const assetId = "00000000-0000-4000-8000-0000000000a1";
const brokerId = "00000000-0000-4000-8000-0000000000b1";
const accounts = [{ id: brokerId, nickname: "Corretora Sintética" }];
const today = "2026-11-05";
const marketView = (price = "32.45", extra: Record<string, unknown> = {}) => ({
  assetId,
  configured: true,
  eligible: true,
  symbol: "SINT3",
  today,
  quote: {
    status: "found",
    source: "brapi",
    quote: {
      symbol: "SINT3",
      name: "Empresa Sintética S.A.",
      currency: "BRL",
      price,
      previousClose: "32",
      changePercent: "1.4",
      // 16:58 in São Paulo.
      marketTime: "2026-11-04T19:58:00.000Z",
    },
    fetchedAt: "2026-11-05T12:00:00.000Z",
    stale: false,
    failure: null,
  },
  history: { status: "unavailable", source: "brapi", failure: "rate-limited" },
  candidate: null,
  ...extra,
});
const savedOperation = (quote: unknown = null) =>
  jsonResponse({ operation: { id: "op1", quote } }, 201);

type Handler = (
  url: string,
  init?: RequestInit,
) => Response | Promise<Response>;
/** Answers by URL, so the market lookup and the save can arrive in any order. */
function route(handlers: Record<string, Handler>) {
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const key = Object.keys(handlers).find((prefix) => url.startsWith(prefix));
    if (!key) throw new Error(`Unexpected fetch ${url}`);
    return (await handlers[key]!(url, init)).clone();
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}
const calls = (spy: ReturnType<typeof route>, prefix: string) =>
  spy.mock.calls.filter(([url]) => String(url).startsWith(prefix));
const bodyOf = (spy: ReturnType<typeof route>, prefix: string) =>
  JSON.parse(String(calls(spy, prefix).at(-1)![1]!.body));
const marketUrl = `/api/investments/assets/${assetId}/market?view=quote`;
const operationsUrl = "/api/investments/operations";

function renderOperation(
  props: Partial<Parameters<typeof OperationForm>[0]> = {},
  options: { locale?: Locale; hidden?: boolean } = {},
) {
  renderUi(
    <OperationForm
      assetId={assetId}
      accounts={accounts}
      today={today}
      quotes={[]}
      marketEnabled
      {...props}
    />,
    options,
  );
  return userEvent.setup();
}
const priceField = () =>
  screen.getByRole("textbox", { name: "Preço unitário (R$)" });
const quantityField = () => screen.getByRole("textbox", { name: "Quantidade" });
const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Registrar operação" }));

afterEach(() => {
  vi.useRealTimers();
});

describe("OperationForm", () => {
  it("starts a new operation from the delayed market price, said to be a reference with its time", async () => {
    route({ [marketUrl]: () => jsonResponse(marketView()) });
    renderOperation();
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    expect(priceField()).toHaveAccessibleDescription(
      /Referência de mercado atrasada · 04\/11.*16:58\. Ajuste se a operação/u,
    );
    expect(document.body.textContent).not.toMatch(/brapi/iu);
  });
  it("marks a stale market suggestion as the last price available", async () => {
    const view = marketView();
    route({
      [marketUrl]: () =>
        jsonResponse({
          ...view,
          quote: { ...view.quote, stale: true, failure: "network" },
        }),
    });
    renderOperation();
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    expect(priceField()).toHaveAccessibleDescription(
      /Referência de mercado atrasada · 04\/11.*Último preço disponível, guardado de uma consulta anterior/u,
    );
  });
  it("saves an untouched suggestion without turning it into the person's quote", async () => {
    const spy = route({
      [marketUrl]: () => jsonResponse(marketView()),
      [operationsUrl]: () => savedOperation(),
    });
    const user = renderOperation();
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    await user.type(quantityField(), "10");
    // Nothing will be recorded, so nothing is previewed.
    expect(screen.queryByText(/cotação manual/u)).not.toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(calls(spy, operationsUrl)).toHaveLength(1));
    expect(bodyOf(spy, operationsUrl)).toEqual({
      assetId,
      accountId: brokerId,
      type: "buy",
      date: today,
      quantity: "10",
      unitPrice: "32.45",
      grossTotal: null,
      costs: "0",
      note: "",
      recordQuote: false,
    });
  });
  it("records the quote when the person types the price, and says so before saving", async () => {
    const spy = route({
      [marketUrl]: () => jsonResponse(marketView()),
      [operationsUrl]: () => savedOperation(),
    });
    const user = renderOperation();
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    await user.clear(priceField());
    await user.type(priceField(), "31,9");
    await user.type(quantityField(), "10");
    expect(
      screen.getByText(/Ao salvar, será registrada uma cotação manual de/u),
    ).toHaveTextContent("R$ 31,90 para 05/11/2026.");
    // Typed, the reference stays visible as a figure to compare.
    expect(priceField()).toHaveAccessibleDescription(
      /Referência de mercado atrasada: R\$\s32,45 · 04\/11/u,
    );
    await save(user);
    await waitFor(() => expect(calls(spy, operationsUrl)).toHaveLength(1));
    expect(bodyOf(spy, operationsUrl)).toMatchObject({
      unitPrice: "31.9",
      grossTotal: null,
      recordQuote: true,
    });
  });
  it("never replaces a price typed before the market answer arrives", async () => {
    let answer!: (response: Response) => void;
    route({
      [marketUrl]: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    const user = renderOperation();
    // While looking up, the field stays usable.
    expect(priceField()).toHaveAccessibleDescription(
      "Buscando referência de mercado…",
    );
    await user.type(priceField(), "30");
    await act(async () => answer(jsonResponse(marketView())));
    await waitFor(() =>
      expect(priceField()).toHaveAccessibleDescription(
        /Referência de mercado atrasada: R\$\s32,45/u,
      ),
    );
    expect(priceField()).toHaveValue("30");
  });
  it("asks for the broker note price when there is no market reference, without inventing one", async () => {
    route({
      [marketUrl]: () =>
        jsonResponse(
          marketView("0", {
            quote: {
              status: "unavailable",
              source: "brapi",
              failure: "rate-limited",
            },
          }),
        ),
    });
    renderOperation();
    await waitFor(() =>
      expect(priceField()).toHaveAccessibleDescription(
        "Informe o preço da nota da corretora.",
      ),
    );
    expect(priceField()).toHaveValue("");
  });
  it("treats a failed lookup like no reference", async () => {
    route({ [marketUrl]: () => jsonResponse({}, 503) });
    renderOperation();
    await waitFor(() =>
      expect(priceField()).toHaveAccessibleDescription(
        "Informe o preço da nota da corretora.",
      ),
    );
    expect(priceField()).toHaveValue("");
  });
  it("does not look up the market when the asset has none", () => {
    const spy = route({});
    renderOperation({ marketEnabled: false });
    expect(spy).not.toHaveBeenCalled();
    expect(priceField()).toHaveAccessibleDescription(
      "Informe o preço da nota da corretora.",
    );
  });
  it("enters a buy by its traded total, shows the derived unit price and sends only the total", async () => {
    const spy = route({
      [marketUrl]: () => jsonResponse(marketView()),
      [operationsUrl]: () =>
        savedOperation({
          outcome: "recorded",
          date: today,
          price: "33.333333",
        }),
    });
    const user = renderOperation();
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    const modes = screen.getByRole("radiogroup", {
      name: "Como informar o preço",
    });
    await user.click(
      within(modes).getByRole("radio", { name: "Total negociado" }),
    );
    const total = screen.getByRole("textbox", {
      name: "Total negociado, sem custos (R$)",
    });
    expect(total).toHaveAccessibleDescription(
      /Informe o total e a quantidade para ver o preço por unidade\./u,
    );
    await user.type(quantityField(), "3");
    await user.type(total, "10000");
    // 100.00 ÷ 3 to six places, half-even, as the server derives it.
    expect(total).toHaveAccessibleDescription(
      /Preço por unidade: R\$\s33,333333/u,
    );
    expect(
      screen.getByText(/Ao salvar, será registrada uma cotação manual de/u),
    ).toHaveTextContent("R$ 33,333333 para 05/11/2026.");
    await save(user);
    await waitFor(() => expect(calls(spy, operationsUrl)).toHaveLength(1));
    expect(bodyOf(spy, operationsUrl)).toMatchObject({
      quantity: "3",
      unitPrice: null,
      grossTotal: "100.00",
      recordQuote: true,
    });
  });
  it("sends the unit price as typed in unit mode, never derived", async () => {
    const spy = route({ [operationsUrl]: () => savedOperation() });
    const user = renderOperation({ marketEnabled: false });
    await user.type(quantityField(), "3");
    await user.type(priceField(), "33,33");
    await save(user);
    await waitFor(() => expect(calls(spy, operationsUrl)).toHaveLength(1));
    expect(bodyOf(spy, operationsUrl)).toMatchObject({
      unitPrice: "33.33",
      grossTotal: null,
    });
  });
  it("offers the total only for a buy", async () => {
    route({});
    const user = renderOperation({ marketEnabled: false });
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "Venda" }));
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(priceField()).toBeInTheDocument();
  });
  it("warns that an existing quote of the day is kept, not overwritten", async () => {
    const quotes: QuoteDay[] = [
      { date: today, price: "30.5", nature: "close" },
    ];
    route({});
    const user = renderOperation({ marketEnabled: false, quotes });
    await user.type(quantityField(), "1");
    await user.type(priceField(), "31");
    expect(
      screen.getByText(/Já existe cotação em 05\/11\/2026/u),
    ).toHaveTextContent(
      "Já existe cotação em 05/11/2026 (R$ 30,50, Fechamento): ela será mantida.",
    );
    expect(
      screen.queryByText(/será registrada uma cotação/u),
    ).not.toBeInTheDocument();
  });
  it("hides the previewed figures in private mode", async () => {
    route({ [marketUrl]: () => jsonResponse(marketView()) });
    const user = renderOperation({}, { hidden: true });
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    await user.clear(priceField());
    await user.type(priceField(), "31");
    const preview = screen.getByText(/será registrada uma cotação manual/u);
    expect(preview).not.toHaveTextContent("31");
    expect(preview).toHaveTextContent("Valor oculto");
    expect(priceField()).toHaveAccessibleDescription(
      /Referência de mercado atrasada:\s.*Valor oculto/u,
    );
    expect(priceField()).not.toHaveAccessibleDescription(/32,45/u);
  });
  it("explains that costs come from the broker note", async () => {
    route({});
    const user = renderOperation({ marketEnabled: false });
    await user.click(screen.getByRole("button", { name: /Custos \(R\$\)/u }));
    expect(
      await screen.findByText(
        /constam na nota da corretora.*Não são estimados a partir do preço de mercado\. Use 0 se não houve custos\./u,
      ),
    ).toBeInTheDocument();
  });
  it("moves focus to the first invalid field instead of sending", async () => {
    const spy = route({});
    const user = renderOperation({ marketEnabled: false });
    await save(user);
    expect(quantityField()).toHaveFocus();
    expect(quantityField()).toHaveAccessibleDescription(/Revise este campo/u);
    expect(spy).not.toHaveBeenCalled();
  });
  it("keeps the position failure message", async () => {
    route({ [operationsUrl]: () => jsonResponse({}, 400) });
    const user = renderOperation({ marketEnabled: false });
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "Venda" }));
    await user.type(quantityField(), "1000");
    await user.type(priceField(), "10");
    await save(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Esta venda é maior do que a posição na data/u,
    );
  });
  it("edits an operation without suggesting a price or recording a quote for an untouched price", async () => {
    const operation = {
      id: "op1",
      version: 4,
      assetId,
      accountId: brokerId,
      type: "buy",
      date: "2026-10-01",
      quantity: "5",
      unitPrice: "20",
      costs: "1.50",
      note: "",
    } as unknown as Operation;
    const spy = route({
      "/api/investments/operations/op1": () => savedOperation(),
    });
    const user = renderOperation({ operation });
    expect(calls(spy, marketUrl)).toHaveLength(0);
    expect(priceField()).toHaveValue("20");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(calls(spy, "/api/investments/operations/op1")).toHaveLength(1),
    );
    expect(bodyOf(spy, "/api/investments/operations/op1")).toMatchObject({
      version: 4,
      details: { unitPrice: "20", recordQuote: false, costs: "1.50" },
    });
  });
  it("keeps an exact traded total when only the note of an existing buy changes", async () => {
    const operation: Operation = {
      id: "op1",
      version: 4,
      assetId,
      accountId: brokerId,
      type: "buy",
      date: "2026-10-01",
      quantity: "1000000",
      unitPrice: "0.000003",
      grossTotal: "3.45",
      costs: "1.50",
      note: "",
      source: "manual",
    };
    const url = `${operationsUrl}/op1`;
    const spy = route({ [url]: () => savedOperation() });
    const user = renderOperation({ operation });
    await user.type(
      screen.getByRole("textbox", { name: "Observação (opcional)" }),
      "Nota sintética",
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(calls(spy, url)).toHaveLength(1));
    expect(bodyOf(spy, url)).toMatchObject({
      version: 4,
      details: {
        unitPrice: null,
        grossTotal: "3.45",
        recordQuote: false,
        costs: "1.50",
        note: "Nota sintética",
      },
    });
  });
  it("announces after the dialog whether the day's quote was recorded or kept", async () => {
    route({
      [operationsUrl]: () =>
        savedOperation({
          outcome: "kept",
          date: today,
          existing: { price: "30", nature: "close", source: "" },
        }),
    });
    renderUi(
      <FormDialog title="Registrar operação" triggerLabel="Abrir">
        <OperationForm
          assetId={assetId}
          accounts={accounts}
          today={today}
          quotes={[]}
          marketEnabled={false}
        />
      </FormDialog>,
      { toaster: true },
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.type(quantityField(), "1");
    await user.type(priceField(), "31");
    await save(user);
    expect(
      await screen.findByText(
        "Operação salva. A cotação de 05/11/2026 já existia e foi mantida.",
      ),
    ).toBeInTheDocument();
  });
  it("reads the same in English", async () => {
    route({ [marketUrl]: () => jsonResponse(marketView()) });
    renderOperation({}, { locale: "en" });
    const price = screen.getByRole("textbox", { name: "Unit price (R$)" });
    await waitFor(() => expect(price).toHaveValue("32.45"));
    expect(price).toHaveAccessibleDescription(
      /^Delayed market reference · 11\/04.*04:58 PM\. Adjust it/u,
    );
    expect(
      screen.getByRole("radio", { name: "Traded total" }),
    ).toBeInTheDocument();
  });
});

const tickers = (extra: Record<string, unknown>[] = []) =>
  jsonResponse({
    status: "found",
    failure: null,
    tickers: [
      { symbol: "SINT3", name: "SINTETICA ON", kind: "stock", assetId: null },
      { symbol: "SINT11", name: "SINTETICA UNT", kind: "unit", assetId: null },
      ...extra,
    ],
  });
const tickerField = () =>
  screen.getByRole("combobox", { name: "Código (ticker)" });
const assetsUrl = "/api/investments/assets";
const tickersUrl = "/api/investments/tickers";

describe("AssetForm", () => {
  it("opens the suggestions outside the scroll area of the dialog, whose edge would cut them", async () => {
    route({ [tickersUrl]: () => tickers() });
    renderUi(
      <FormDialog title="Novo ativo" triggerLabel="Abrir">
        <AssetForm />
      </FormDialog>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.type(tickerField(), "sint");
    const list = await screen.findByRole("listbox");
    expect(list.parentElement).toBe(screen.getByRole("dialog"));
    expect(tickerField()).toHaveAttribute("aria-controls", list.id);
  });
  it("sends the ticker search only from the ticker field and lets other assets keep a code outside the exchange", async () => {
    const spy = route({
      [tickersUrl]: () => tickers(),
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "sint3");
    await screen.findByRole("option", { name: /SINT3/u });
    await user.type(
      screen.getByRole("textbox", { name: "Nome" }),
      "Projeto sintético",
    );
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "Outro" }));
    await user.click(
      screen.getByRole("checkbox", { name: "Negociado em bolsa" }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar ativo" }));
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(calls(spy, tickersUrl).map(([url]) => url)).toEqual([
      `${tickersUrl}?q=sint3`,
    ]);
    expect(bodyOf(spy, assetsUrl)).toMatchObject({
      ticker: "SINT3",
      name: "Projeto sintético",
      assetClass: "other",
      listed: false,
    });
  });
  it("never offers the previous query's suggestions while the next one loads", async () => {
    route({
      [tickersUrl]: (url) =>
        url.endsWith("si") ? tickers() : new Promise<Response>(() => {}),
    });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "si");
    await screen.findByRole("option", { name: /SINT3/u });
    await user.type(tickerField(), "z");
    await user.keyboard("{ArrowDown}");
    expect(
      screen.queryByRole("option", { name: /SINT3/u }),
    ).not.toBeInTheDocument();
    expect(tickerField()).toHaveAttribute("aria-expanded", "false");
    expect(tickerField()).toHaveValue("siz");
  });
  it("searches after a pause, fills ticker, name and type from the keyboard, and sends the kind's class", async () => {
    const spy = route({
      [tickersUrl]: () => tickers(),
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "si");
    const list = await screen.findByRole("listbox", {
      name: "Sugestões de código",
    });
    expect(calls(spy, tickersUrl)).toHaveLength(1);
    expect(String(calls(spy, tickersUrl)[0]![0])).toBe(`${tickersUrl}?q=si`);
    expect(tickerField()).toHaveAttribute("aria-expanded", "true");
    expect(tickerField()).toHaveAttribute("aria-controls", list.id);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    const second = within(list).getAllByRole("option")[1]!;
    expect(second).toHaveAttribute("aria-selected", "true");
    expect(tickerField()).toHaveAttribute("aria-activedescendant", second.id);
    expect(second).toHaveTextContent("SINT11");
    expect(second).toHaveTextContent("Unit");
    await user.keyboard("{Enter}");
    expect(tickerField()).toHaveValue("SINT11");
    expect(tickerField()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue(
      "SINTETICA UNT",
    );
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Unit",
    );
    await user.click(screen.getByRole("button", { name: "Salvar ativo" }));
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toEqual({
      name: "SINTETICA UNT",
      ticker: "SINT11",
      assetClass: "unit",
      listed: true,
      currency: "BRL",
    });
  });
  it("keeps the listing checkbox available and editable after choosing a ticker", async () => {
    route({ [tickersUrl]: () => tickers() });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "si");
    await user.click(await screen.findByRole("option", { name: /SINT11/u }));
    const listed = screen.getByRole("checkbox", {
      name: "Negociado em bolsa",
    });
    expect(listed).toBeChecked();
    await user.click(listed);
    expect(listed).not.toBeChecked();
  });
  it("does not search before two characters and closes the list with Escape", async () => {
    const spy = route({ [tickersUrl]: () => tickers() });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "s");
    await new Promise((done) => setTimeout(done, 450));
    expect(calls(spy, tickersUrl)).toHaveLength(0);
    await user.type(tickerField(), "i");
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");
    expect(tickerField()).toHaveAttribute("aria-expanded", "false");
  });
  it("keeps a name the person typed and fills it only when empty or auto-filled", async () => {
    route({ [tickersUrl]: () => tickers() });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    const name = screen.getByRole("textbox", { name: "Nome" });
    await user.type(name, "Minha empresa");
    await user.type(tickerField(), "si");
    await user.click(await screen.findByRole("option", { name: /SINT3/u }));
    expect(tickerField()).toHaveValue("SINT3");
    expect(name).toHaveValue("Minha empresa");
  });
  it("points to an asset already registered instead of filling a duplicate", async () => {
    route({
      [tickersUrl]: () =>
        tickers([
          {
            symbol: "SINT4",
            name: "SINTETICA PN",
            kind: "stock",
            assetId: "00000000-0000-4000-8000-0000000000c1",
          },
        ]),
    });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "si");
    const option = await screen.findByRole("option", { name: /SINT4/u });
    expect(option).toHaveTextContent("já cadastrado");
    await user.click(option);
    expect(screen.getByText("SINT4 já está cadastrado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir ativo" })).toHaveAttribute(
      "href",
      "/app/investments/assets/00000000-0000-4000-8000-0000000000c1",
    );
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("");
  });
  it("lets the person type everything when the search is unavailable", async () => {
    const spy = route({
      [tickersUrl]: () =>
        jsonResponse({
          status: "unavailable",
          failure: "rate-limited",
          tickers: [],
        }),
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(tickerField(), "snte3");
    expect(await screen.findByRole("note")).toHaveTextContent(
      "A busca de códigos está indisponível agora. Digite o código, o nome e o tipo.",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "A busca de códigos está indisponível agora. Digite o código, o nome e o tipo.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Nome" }), "Sintética");
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "Fundo" }));
    await user.click(
      screen.getByRole("checkbox", { name: "Negociado em bolsa" }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar ativo" }));
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toEqual({
      name: "Sintética",
      ticker: "SNTE3",
      assetClass: "fund",
      listed: false,
      currency: "BRL",
    });
  });
  it("clears an old search warning while checking a new query", async () => {
    let callsCount = 0;
    route({
      [tickersUrl]: () => {
        callsCount += 1;
        return callsCount === 1
          ? jsonResponse({ status: "unavailable", tickers: [] }, 503)
          : new Promise<Response>(() => {});
      },
    });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    const ticker = tickerField();
    await user.type(ticker, "si");
    expect(await screen.findByRole("note")).toHaveTextContent(
      "A busca de códigos está indisponível agora. Digite o código, o nome e o tipo.",
    );
    await user.type(ticker, "n");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
  it("refuses a company name left in the ticker field", async () => {
    const spy = route({ [tickersUrl]: () => tickers([]) });
    renderUi(<AssetForm />);
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Nome" }), "Sintética");
    await user.type(tickerField(), "empresa sintetica");
    await user.click(screen.getByRole("button", { name: "Salvar ativo" }));
    expect(tickerField()).toHaveFocus();
    expect(tickerField()).toHaveAccessibleDescription(
      "Use um código de 3 a 12 letras e números, ou escolha uma sugestão.",
    );
    expect(calls(spy, assetsUrl)).toHaveLength(0);
  });
  it("keeps class and listing as separate choices and explains ON, PN and listed funds", async () => {
    const asset: Asset = {
      id: "a1",
      version: 2,
      name: "Fundo Sintético",
      ticker: "SNTI11",
      assetClass: "fund",
      listed: true,
      currency: "BRL",
      archived: false,
    };
    const spy = route({
      [`${assetsUrl}/a1`]: () => jsonResponse({ asset }),
    });
    renderUi(<AssetForm asset={asset} />);
    const user = userEvent.setup();
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Fundo",
    );
    expect(
      screen.getByRole("checkbox", { name: "Negociado em bolsa" }),
    ).toBeChecked();
    await user.click(screen.getByRole("button", { name: /Ajuda.*Tipo/u }));
    expect(
      await screen.findByText(/FI-Infra, Fiagro, FIDC e FIP/u),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(calls(spy, `${assetsUrl}/a1`)).toHaveLength(1));
    expect(bodyOf(spy, `${assetsUrl}/a1`)).toEqual({
      action: "edit",
      version: 2,
      details: {
        name: "Fundo Sintético",
        ticker: "SNTI11",
        assetClass: "fund",
        listed: true,
        currency: "BRL",
      },
    });
  });
  it("preserves an older asset's listing flag during an unrelated edit", async () => {
    const asset: Asset = {
      id: "a1",
      version: 2,
      name: "Ativo sintético",
      ticker: "SNTI3",
      assetClass: "stock",
      listed: false,
      currency: "BRL",
      archived: false,
    };
    const url = `${assetsUrl}/a1`;
    const spy = route({ [url]: () => jsonResponse({ asset }) });
    renderUi(<AssetForm asset={asset} />);
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Nome" }), " revisado");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(calls(spy, url)).toHaveLength(1));
    expect(bodyOf(spy, url).details).toMatchObject({
      assetClass: "stock",
      listed: false,
      name: "Ativo sintético revisado",
    });
  });
  it("keeps the crypto note", async () => {
    route({});
    renderUi(<AssetForm />, { locale: "en" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(
      await screen.findByRole("option", { name: "Crypto asset" }),
    );
    expect(
      screen.getByRole("checkbox", { name: /^Exchange-traded/u }),
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: /^Exchange-traded/u }),
    ).not.toBeChecked();
    expect(screen.getByRole("note")).toHaveTextContent(/^Crypto asset:/u);
  });
});

const quote = (extra: Partial<Quote> = {}): Quote => ({
  id: "q1",
  version: 3,
  assetId,
  date: "2026-11-04",
  price: "41.18",
  nature: "delayed",
  source: "brapi",
  ...extra,
});
const quotesUrl = "/api/investments/quotes";

describe("QuoteForm", () => {
  it("offers only the natures a person can state for a new quote", async () => {
    renderUi(<QuoteForm assetId={assetId} today={today} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      "Manual",
      "Fechamento",
      "Valor patrimonial da cota",
    ]);
  });
  it("shows a recorded market quote's nature and source in words while it stays as recorded", async () => {
    const spy = route({
      [`${quotesUrl}/q1`]: () => jsonResponse({ quote: quote() }),
    });
    renderUi(<QuoteForm assetId={assetId} today={today} quote={quote()} />);
    const user = userEvent.setup();
    expect(screen.getByRole("group", { name: "Tipo" })).toHaveTextContent(
      "Atrasada",
    );
    expect(screen.getByRole("group", { name: "Fonte" })).toHaveTextContent(
      "Mercado (atrasado)",
    );
    expect(document.body.textContent).not.toMatch(/brapi/iu);
    expect(
      screen.queryByRole("combobox", { name: "Tipo" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(calls(spy, `${quotesUrl}/q1`)).toHaveLength(1));
    expect(bodyOf(spy, `${quotesUrl}/q1`)).toEqual({
      version: 3,
      details: {
        assetId,
        date: "2026-11-04",
        price: "41.18",
        nature: "delayed",
        source: "brapi",
      },
    });
  });
  it("makes a changed market quote the person's own, with a nature they can state", async () => {
    const spy = route({
      [`${quotesUrl}/q1`]: () => jsonResponse({ quote: quote() }),
    });
    renderUi(<QuoteForm assetId={assetId} today={today} quote={quote()} />);
    const user = userEvent.setup();
    const price = screen.getByRole("textbox", { name: "Preço unitário (R$)" });
    await user.clear(price);
    await user.type(price, "40");
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Manual",
    );
    expect(
      screen.getByRole("textbox", { name: "Fonte (opcional)" }),
    ).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(calls(spy, `${quotesUrl}/q1`)).toHaveLength(1));
    expect(bodyOf(spy, `${quotesUrl}/q1`).details).toMatchObject({
      price: "40",
      nature: "manual",
      source: "",
    });
  });
  it("names the operation source and keeps it while the quote is unchanged", async () => {
    const own = quote({ nature: "manual", source: "operation" });
    const spy = route({
      [`${quotesUrl}/q1`]: () => jsonResponse({ quote: own }),
    });
    renderUi(<QuoteForm assetId={assetId} today={today} quote={own} />, {
      locale: "en",
    });
    const user = userEvent.setup();
    expect(screen.getByRole("group", { name: "Source" })).toHaveTextContent(
      "Trade",
    );
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls(spy, `${quotesUrl}/q1`)).toHaveLength(1));
    expect(bodyOf(spy, `${quotesUrl}/q1`).details).toMatchObject({
      nature: "manual",
      source: "operation",
    });
  });
  it("names a stored market close even if the market provider changed", () => {
    renderUi(
      <QuoteForm
        assetId={assetId}
        today={today}
        quote={quote({ nature: "close" })}
        marketSource="another-provider"
      />,
    );
    expect(screen.getByRole("group", { name: "Fonte" })).toHaveTextContent(
      "Mercado (atrasado)",
    );
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Fechamento",
    );
  });
});
