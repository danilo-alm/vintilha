import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  AssetForm,
  DeclarationForm,
  EventForm,
  IncomeForm,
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
      assetName="FICT11"
      accounts={accounts}
      today={today}
      quotes={[]}
      marketEnabled
      {...props}
    />,
    options,
  );
  return userEvent.setup({ delay: null });
}
const press = (
  user: ReturnType<typeof userEvent.setup>,
  name: string | RegExp,
) => user.click(screen.getByRole("button", { name }));
/** Answers the type and the quantity, and stops at the price. */
async function toPrice(
  user: ReturnType<typeof userEvent.setup>,
  quantity = "10",
  type = "Comprei",
) {
  await press(user, type);
  await user.type(quantityField(), `${quantity}{Enter}`);
}
const priceField = () =>
  screen.getByRole("textbox", { name: "Preço unitário" });
const quantityField = () => screen.getByRole("textbox", { name: "Quantidade" });
const save = async (user: ReturnType<typeof userEvent.setup>) => {
  await press(user, "Continuar");
  await press(user, "Registrar operação");
};

afterEach(() => {
  vi.useRealTimers();
});

describe("OperationForm", () => {
  it("starts a new operation from the delayed market price, said to be a reference with its time", async () => {
    route({ [marketUrl]: () => jsonResponse(marketView()) });
    await toPrice(renderOperation());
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
    await toPrice(renderOperation());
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
    await toPrice(user);
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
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
      cashAccountId: null,
    });
  });
  it("asks which account the money left, and says it only for a new trade", async () => {
    const spy = route({
      [marketUrl]: () => jsonResponse(marketView()),
      [operationsUrl]: () => savedOperation(),
    });
    const checking = "00000000-0000-4000-8000-00000000c0c0";
    const user = renderOperation({
      cashAccounts: [
        {
          id: checking,
          nickname: "Conta do dia a dia",
          institutionId: null,
          type: "checking",
        },
      ],
    });
    await toPrice(user);
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    await press(user, "Continuar");
    expect(
      screen.getByRole("heading", { name: "De onde saiu o dinheiro?" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Não mexer em nenhuma conta" }),
    ).toBeVisible();
    await press(user, "Conta do dia a dia");
    await press(user, "Registrar operação");
    await waitFor(() => expect(calls(spy, operationsUrl)).toHaveLength(1));
    expect(bodyOf(spy, operationsUrl)).toMatchObject({
      cashAccountId: checking,
    });
  });
  it("records the quote when the person types the price, and says so before saving", async () => {
    const spy = route({
      [marketUrl]: () => jsonResponse(marketView()),
      [operationsUrl]: () => savedOperation(),
    });
    const user = renderOperation();
    await toPrice(user);
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    await user.clear(priceField());
    await user.type(priceField(), "31,9");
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
    await toPrice(user);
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
    await toPrice(renderOperation());
    await waitFor(() =>
      expect(priceField()).toHaveAccessibleDescription(
        "Informe o preço da nota da corretora.",
      ),
    );
    expect(priceField()).toHaveValue("");
  });
  it("treats a failed lookup like no reference", async () => {
    route({ [marketUrl]: () => jsonResponse({}, 503) });
    await toPrice(renderOperation());
    await waitFor(() =>
      expect(priceField()).toHaveAccessibleDescription(
        "Informe o preço da nota da corretora.",
      ),
    );
    expect(priceField()).toHaveValue("");
  });
  it("does not look up the market when the asset has none", async () => {
    const spy = route({});
    await toPrice(renderOperation({ marketEnabled: false }));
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
    await toPrice(user, "3");
    await waitFor(() => expect(priceField()).toHaveValue("32,45"));
    const modes = screen.getByRole("radiogroup", {
      name: "Como informar o preço",
    });
    await user.click(
      within(modes).getByRole("radio", { name: "Total negociado" }),
    );
    const total = screen.getByRole("textbox", {
      name: "Total negociado, sem custos",
    });
    expect(total).toHaveAccessibleDescription(
      /Informe o total e a quantidade para ver o preço por unidade\./u,
    );
    await user.type(total, "100");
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
    await toPrice(user, "3");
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
    await toPrice(user);
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
    await press(user, /^Tipo/u);
    await press(user, "Vendi");
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(priceField()).toBeInTheDocument();
  });
  it("warns that an existing quote of the day is kept, not overwritten", async () => {
    const quotes: QuoteDay[] = [
      { date: today, price: "30.5", nature: "close" },
    ];
    route({});
    const user = renderOperation({ marketEnabled: false, quotes });
    await toPrice(user, "1");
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
    await toPrice(user);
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
    await toPrice(user);
    await user.type(priceField(), "10{Enter}");
    await press(user, /^Custos/u);
    await press(user, /^Ajuda.*Custos/u);
    expect(
      await screen.findByText(
        /constam na nota da corretora.*Não são estimados a partir do preço de mercado\. Use 0 se não houve custos\./u,
      ),
    ).toBeInTheDocument();
  });
  it("keeps the person on a quantity the server would refuse", async () => {
    const spy = route({});
    const user = renderOperation({ marketEnabled: false });
    await press(user, "Comprei");
    await user.type(quantityField(), "0{Enter}");
    await waitFor(() => expect(quantityField()).toHaveFocus());
    expect(quantityField()).toHaveAccessibleDescription(
      /Use um número com até 8 casas/u,
    );
    expect(spy).not.toHaveBeenCalled();
  });
  it("keeps the position failure message", async () => {
    route({ [operationsUrl]: () => jsonResponse({}, 400) });
    const user = renderOperation({ marketEnabled: false });
    await toPrice(user, "1000", "Vendi");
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
    await press(user, /^Preço/u);
    expect(priceField()).toHaveValue("20");
    await press(user, "Cancelar");
    await press(user, "Observação");
    await user.type(
      screen.getByRole("textbox", { name: "Observação (opcional)" }),
      "Nota{Enter}",
    );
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
    await press(user, "Observação");
    await user.type(
      screen.getByRole("textbox", { name: "Observação (opcional)" }),
      "Nota sintética",
    );
    await press(user, "Salvar");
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
          assetName="FICT11"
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
    await toPrice(user, "1");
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
    const user = renderOperation({}, { locale: "en" });
    await press(user, "I bought");
    await user.type(
      screen.getByRole("textbox", { name: "Quantity" }),
      "1{Enter}",
    );
    const price = screen.getByRole("textbox", { name: "Unit price" });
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
  const start = (props: { asset?: Asset } = {}, locale: Locale = "pt-BR") => {
    renderUi(<AssetForm {...props} />, { locale });
    return userEvent.setup({ delay: null });
  };
  it("opens the suggestions outside the scroll area of the dialog, whose edge would cut them", async () => {
    route({ [tickersUrl]: () => tickers() });
    renderUi(
      <FormDialog title="Novo ativo" triggerLabel="Abrir">
        <AssetForm />
      </FormDialog>,
    );
    const user = userEvent.setup({ delay: null });
    await press(user, "Abrir");
    await user.type(tickerField(), "sint");
    const list = await screen.findByRole("listbox");
    expect(list.parentElement).toBe(screen.getByRole("dialog"));
    expect(tickerField()).toHaveAttribute("aria-controls", list.id);
  });
  it("asks the name and the type of a code that was typed and not chosen", async () => {
    const spy = route({
      [tickersUrl]: () => tickers(),
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    const user = start();
    await user.type(tickerField(), "sint3");
    await screen.findByRole("option", { name: /SINT3/u });
    await press(user, "Continuar");
    await user.type(
      screen.getByRole("textbox", { name: "Nome" }),
      "Projeto sintético{Enter}",
    );
    await press(user, "Outro");
    // Listing stays an independent choice.
    await press(user, /^Negociado em bolsa/u);
    await user.click(
      screen.getByRole("checkbox", { name: "Negociado em bolsa" }),
    );
    await press(user, "Salvar ativo");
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
    const user = start();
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
  it("answers name and type with a suggestion chosen from the keyboard, and goes straight to the review", async () => {
    const spy = route({
      [tickersUrl]: () => tickers(),
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    const user = start();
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
    expect(
      await screen.findByRole("heading", { name: "Confira e salve" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /^Código/u })).toHaveTextContent(
      "SINT11",
    );
    expect(
      screen.getByText(/SINTETICA UNT/u, { selector: "p span" }),
    ).toBeVisible();
    await press(user, "Salvar ativo");
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toEqual({
      name: "SINTETICA UNT",
      ticker: "SINT11",
      assetClass: "unit",
      listed: true,
      currency: "BRL",
    });
  });
  it("lets the person change what the suggestion answered", async () => {
    const spy = route({
      [tickersUrl]: () => tickers(),
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    const user = start();
    await user.type(tickerField(), "si");
    await user.click(await screen.findByRole("option", { name: /SINT11/u }));
    await press(user, /^Nome/u);
    const name = screen.getByRole("textbox", { name: "Nome" });
    await user.clear(name);
    await user.type(name, "Minha empresa{Enter}");
    await press(user, /^Negociado em bolsa/u);
    const listed = screen.getByRole("checkbox", {
      name: "Negociado em bolsa",
    });
    expect(listed).toBeChecked();
    await user.click(listed);
    await press(user, "Salvar ativo");
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toMatchObject({
      ticker: "SINT11",
      name: "Minha empresa",
      listed: false,
    });
  });
  it("does not search before two characters and closes the list with Escape", async () => {
    const spy = route({ [tickersUrl]: () => tickers() });
    const user = start();
    await user.type(tickerField(), "s");
    await new Promise((done) => setTimeout(done, 450));
    expect(calls(spy, tickersUrl)).toHaveLength(0);
    await user.type(tickerField(), "i");
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");
    expect(tickerField()).toHaveAttribute("aria-expanded", "false");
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
    const user = start();
    await user.type(tickerField(), "si");
    const option = await screen.findByRole("option", { name: /SINT4/u });
    expect(option).toHaveTextContent("já cadastrado");
    await user.click(option);
    expect(screen.getByText("SINT4 já está cadastrado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir ativo" })).toHaveAttribute(
      "href",
      "/app/investments/assets/00000000-0000-4000-8000-0000000000c1",
    );
    // Still on the code: nothing was answered.
    expect(tickerField()).toBeVisible();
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
    const user = start();
    await user.type(tickerField(), "snte3");
    expect(await screen.findByRole("note")).toHaveTextContent(
      "A busca de códigos está indisponível agora. Digite o código, o nome e o tipo.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await press(user, "Continuar");
    await user.type(
      screen.getByRole("textbox", { name: "Nome" }),
      "Sintética{Enter}",
    );
    await press(user, "Fundo");
    await press(user, "Salvar ativo");
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toEqual({
      name: "Sintética",
      ticker: "SNTE3",
      assetClass: "fund",
      listed: true,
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
    const user = start();
    const ticker = tickerField();
    await user.type(ticker, "si");
    expect(await screen.findByRole("note")).toHaveTextContent(
      "A busca de códigos está indisponível agora. Digite o código, o nome e o tipo.",
    );
    await user.type(ticker, "n");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
  it("refuses a company name left in the code", async () => {
    const spy = route({ [tickersUrl]: () => tickers([]) });
    const user = start();
    await user.type(tickerField(), "empresa sintetica");
    await press(user, "Continuar");
    await waitFor(() => expect(tickerField()).toHaveFocus());
    expect(tickerField()).toHaveAccessibleDescription(
      "Use um código de 3 a 12 letras e números, ou escolha uma sugestão.",
    );
    expect(calls(spy, assetsUrl)).toHaveLength(0);
  });
  it("goes on without a code, for what is not traded on the exchange", async () => {
    const spy = route({
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    const user = start();
    await press(user, "Pular por enquanto");
    await user.type(
      screen.getByRole("textbox", { name: "Nome" }),
      "Fundo sintético{Enter}",
    );
    await press(user, "Fundo");
    await press(user, "Salvar ativo");
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toMatchObject({ ticker: null });
  });
  it("keeps class and listing as separate lines and explains ON, PN and listed funds", async () => {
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
    const url = `${assetsUrl}/a1`;
    const spy = route({ [url]: () => jsonResponse({ asset }) });
    const user = start({ asset });
    expect(
      screen.getByRole("button", { name: /^Negociado em bolsa/u }),
    ).toHaveTextContent("Sim");
    await press(user, /Ajuda.*Tipo/u);
    expect(
      await screen.findByText(/FI-Infra, Fiagro, FIDC e FIP/u),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(await screen.findByRole("option", { name: "ETF" }));
    await waitFor(() => expect(calls(spy, url)).toHaveLength(1));
    expect(bodyOf(spy, url)).toEqual({
      action: "edit",
      version: 2,
      details: {
        name: "Fundo Sintético",
        ticker: "SNTI11",
        assetClass: "etf",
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
    const user = start({ asset });
    await press(user, /^Nome/u);
    await user.type(
      screen.getByRole("textbox", { name: "Nome" }),
      " revisado{Enter}",
    );
    await waitFor(() => expect(calls(spy, url)).toHaveLength(1));
    expect(bodyOf(spy, url).details).toMatchObject({
      assetClass: "stock",
      listed: false,
      name: "Ativo sintético revisado",
    });
  });
  it("keeps the crypto note, and a crypto asset is never listed", async () => {
    const spy = route({
      [assetsUrl]: () => jsonResponse({ asset: { id: "a1" } }, 201),
    });
    const user = start({}, "en");
    await press(user, "Skip for now");
    await user.type(
      screen.getByRole("textbox", { name: "Name" }),
      "Synthetic{Enter}",
    );
    await press(user, "Crypto asset");
    expect(screen.getByRole("note")).toHaveTextContent(/^Crypto asset:/u);
    expect(
      screen.queryByRole("button", { name: /^Exchange-traded/u }),
    ).toBeNull();
    await press(user, "Save asset");
    await waitFor(() => expect(calls(spy, assetsUrl)).toHaveLength(1));
    expect(bodyOf(spy, assetsUrl)).toMatchObject({
      assetClass: "crypto",
      listed: false,
    });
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
    const spy = route({
      [quotesUrl]: () => jsonResponse({ quote: quote() }, 201),
    });
    renderUi(<QuoteForm assetId={assetId} today={today} />);
    const user = userEvent.setup({ delay: null });
    await user.type(priceField(), "10{Enter}");
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      "Manual",
      "Fechamento",
      "Valor patrimonial da cota",
    ]);
    await user.click(options[1]!);
    await press(user, "Adicionar cotação");
    await waitFor(() => expect(calls(spy, quotesUrl)).toHaveLength(1));
    expect(bodyOf(spy, quotesUrl)).toEqual({
      assetId,
      date: today,
      price: "10",
      nature: "close",
      source: "",
    });
  });
  it("names the type and the source of a recorded market quote, and does not let them change alone", () => {
    renderUi(<QuoteForm assetId={assetId} today={today} quote={quote()} />);
    const line = (name: string) => screen.getByText(name).closest("li");
    expect(line("Tipo")).toHaveTextContent("Atrasada");
    expect(line("Fonte")).toHaveTextContent("Mercado (atrasado)");
    expect(document.body.textContent).not.toMatch(/brapi/iu);
    expect(screen.queryByRole("combobox", { name: "Tipo" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Fonte/u })).toBeNull();
  });
  it("makes a changed market quote the person's own, with a nature they can state", async () => {
    const spy = route({
      [`${quotesUrl}/q1`]: () => jsonResponse({ quote: quote() }),
    });
    renderUi(<QuoteForm assetId={assetId} today={today} quote={quote()} />);
    const user = userEvent.setup({ delay: null });
    await press(user, /^Preço unitário/u);
    expect(screen.queryByRole("combobox", { name: "Tipo" })).toBeNull();
    await user.clear(priceField());
    await user.type(priceField(), "40");
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Manual",
    );
    expect(
      screen.getByRole("textbox", { name: "Fonte (opcional)" }),
    ).toHaveValue("");
    await press(user, "Salvar");
    await waitFor(() => expect(calls(spy, `${quotesUrl}/q1`)).toHaveLength(1));
    expect(bodyOf(spy, `${quotesUrl}/q1`)).toEqual({
      version: 3,
      details: {
        assetId,
        date: "2026-11-04",
        price: "40",
        nature: "manual",
        source: "",
      },
    });
  });
  it("names the operation source and keeps it while the price and the day are the same", async () => {
    const own = quote({ nature: "manual", source: "operation" });
    const spy = route({
      [`${quotesUrl}/q1`]: () => jsonResponse({ quote: own }),
    });
    renderUi(<QuoteForm assetId={assetId} today={today} quote={own} />, {
      locale: "en",
    });
    const user = userEvent.setup({ delay: null });
    expect(screen.getByText("Source").closest("li")).toHaveTextContent("Trade");
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Close" }));
    await waitFor(() => expect(calls(spy, `${quotesUrl}/q1`)).toHaveLength(1));
    expect(bodyOf(spy, `${quotesUrl}/q1`).details).toMatchObject({
      nature: "close",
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
    expect(screen.getByText("Fonte").closest("li")).toHaveTextContent(
      "Mercado (atrasado)",
    );
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveTextContent(
      "Fechamento",
    );
  });
});

describe("the other records of an asset", () => {
  const other = {
    id: "00000000-0000-4000-8000-0000000000b2",
    nickname: "Outra",
  };
  it("declares a position with an unknown cost, asking the broker only when there is more than one", async () => {
    const spy = route({
      "/api/investments/declarations": () =>
        jsonResponse({ declaration: { id: "d1" } }, 201),
    });
    renderUi(
      <DeclarationForm
        assetId={assetId}
        accounts={[...accounts, other]}
        today={today}
      />,
    );
    const user = userEvent.setup({ delay: null });
    await press(user, "Outra");
    await user.type(quantityField(), "0,5{Enter}");
    await press(user, "Pular por enquanto");
    await press(user, "Informar posição");
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(bodyOf(spy, "/api")).toEqual({
      assetId,
      accountId: other.id,
      effectiveDate: today,
      quantity: "0.5",
      costTotal: null,
      cause: "unspecified",
      note: "",
    });
  });
  it("registers an income by its value per unit, and asks when it is due only if it did not arrive", async () => {
    const spy = route({
      "/api/investments/incomes": () =>
        jsonResponse({ income: { id: "i1" } }, 201),
    });
    renderUi(
      <IncomeForm
        assetId={assetId}
        accounts={accounts}
        today={today}
        defaults={{ kind: "jcp", gross: false, accountId: brokerId }}
      />,
    );
    const user = userEvent.setup({ delay: null });
    await press(user, "Dividendo");
    await user.click(screen.getByRole("radio", { name: "Por unidade" }));
    await user.type(
      screen.getByRole("textbox", { name: "Por unidade" }),
      "0{Enter}",
    );
    expect(screen.getByText("Informe um valor maior que zero.")).toBeVisible();
    await user.type(
      screen.getByRole("textbox", { name: "Por unidade" }),
      ",12{Enter}",
    );
    await press(user, "Ainda vou receber");
    expect(
      screen.getByRole("heading", { name: "Quando deve cair?" }),
    ).toBeVisible();
    await user.click(screen.getByRole("gridcell", { name: /20 de novembro/u }));
    await press(user, "Quantidade que deu direito");
    await user.type(
      screen.getByRole("textbox", { name: "Quantidade que deu direito" }),
      "100",
    );
    expect(
      screen.getByRole("combobox", { name: "Base da quantidade" }),
    ).toBeInTheDocument();
    await press(user, "Registrar provento");
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(bodyOf(spy, "/api")).toEqual({
      assetId,
      kind: "dividend",
      status: "expected",
      date: "2026-11-20",
      rightsDate: null,
      entryMode: "per-unit",
      unitValue: "0.12",
      total: null,
      gross: false,
      eligibleQuantity: "100",
      quantityBasis: "declared",
      accountId: brokerId,
      note: "",
    });
  });
  it("warns that the factors of an event look swapped, and sends them as typed", async () => {
    const spy = route({
      "/api/investments/events": () =>
        jsonResponse({ event: { id: "e" } }, 201),
    });
    renderUi(<EventForm assetId={assetId} />);
    const user = userEvent.setup({ delay: null });
    await press(user, "Desdobramento");
    await user.type(screen.getByLabelText("De (unidades)"), "2");
    await user.type(screen.getByLabelText("Para (unidades)"), "1");
    expect(screen.getByText(/confira a ordem dos fatores/u)).toBeVisible();
    await user.clear(screen.getByLabelText("Para (unidades)"));
    await user.type(screen.getByLabelText("Para (unidades)"), "10{Enter}");
    expect(screen.queryByText(/confira a ordem dos fatores/u)).toBeNull();
    expect(screen.getByRole("button", { name: /^Efeito/u })).toHaveTextContent(
      "2 viram 10",
    );
    await user.click(screen.getAllByRole("gridcell")[10]!);
    await press(user, "Registrar evento");
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(bodyOf(spy, "/api")).toMatchObject({
      type: "split",
      factorFrom: "2",
      factorTo: "10",
      note: "",
    });
  });
});
