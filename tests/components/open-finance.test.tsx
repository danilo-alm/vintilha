import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import {
  ConnectionPanel,
  type ConnectionsView,
  type ImportPreview,
  type ImportResult,
} from "@/modules/open-finance/components/connection-panel";
import {
  cachedRead,
  jsonResponse,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

const result: ImportResult = {
  created: 1,
  associated: 1,
  updated: 0,
  duplicates: 2,
  review: 1,
  failed: 0,
  partial: true,
};
const connection = {
  id: "consent-synthetic",
  institutionName: "Instituição sintética",
  status: "authorised",
  products: ["accounts" as const],
  confirmedAt: null,
  lastConsultedAt: null,
  lastResult: null,
};
const view: ConnectionsView = {
  configured: true,
  mode: "sandbox",
  linkage: "consent",
  institutions: [
    {
      id: "institution-synthetic",
      name: "Instituição sintética",
      type: "PERSONAL",
      products: ["accounts", "cards", "investments"],
      organizationName: "Organização sintética",
    },
  ],
  connections: [connection],
};
const preview: ImportPreview = {
  id: "consent-synthetic",
  revision: "revision-synthetic",
  queriedAt: "2026-11-07T12:00:00Z",
  status: "authorised",
  warnings: [],
  resources: [
    {
      externalId: "resource-synthetic",
      kind: "account",
      name: "Conta externa sintética",
      currency: "BRL",
      balance: null,
    },
  ],
};
const [account] = preview.resources;
/** An account that may be the one the person already keeps by hand: the only thing worth asking. */
const asking: ImportPreview = {
  ...preview,
  resources: [
    {
      ...account!,
      candidates: [
        { id: "local-synthetic", nickname: "Minha conta sintética" },
      ],
    },
  ],
};
async function choose(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("combobox", { name: label }));
  await user.click(await screen.findByRole("option", { name: option }));
}
async function importAll(next = preview, ...after: Response[]) {
  const spy = stubFetch(
    jsonResponse(view),
    jsonResponse(next),
    ...(after.length ? after : [jsonResponse(result), jsonResponse(view)]),
  );
  renderUi(<ConnectionPanel selectedId={connection.id} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Importar tudo" }),
  );
  return spy;
}
async function showQuestions(next = asking) {
  const spy = await importAll(next);
  await screen.findByRole("heading", { name: "Falta só confirmar isto" });
  return spy;
}
/** The first button on the page belongs to the connection; the second answers the questions. */
const finish = () =>
  screen.getAllByRole("button", { name: "Importar tudo" }).at(-1)!;

describe("Open Finance consent and initial preview", () => {
  it("announces loading without presenting an enabled consent form", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderUi(<ConnectionPanel />);
    expect(await screen.findByText("Carregando conexões…")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(
      screen.queryByRole("button", { name: "Continuar" }),
    ).not.toBeInTheDocument();
  });
  it.each(["sandbox", "production"] as const)(
    "warns about made-up data only in the sandbox (%s)",
    async (mode) => {
      stubFetch(jsonResponse({ ...view, mode }));
      renderUi(<ConnectionPanel />);
      await screen.findByRole("button", { name: "Continuar" });
      expect(screen.queryAllByText(/Ambiente de teste/u)).toHaveLength(
        mode === "sandbox" ? 1 : 0,
      );
    },
  );
  it("keeps the page usable without credentials and has no mode selector", async () => {
    stubFetch(jsonResponse({ ...view, configured: false }));
    renderUi(<ConnectionPanel />, { locale: "en" });
    await screen.findByRole("heading", {
      name: "Connecting to banks is not working yet",
    });
    expect(
      screen.getByRole("link", { name: "Import a statement" }),
    ).toHaveAttribute("href", "/app/imports/new");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: /CPF/u }),
    ).not.toBeInTheDocument();
  });
  it("requires explicit terms acceptance, sends every category unless one is removed and clears the transient CPF", async () => {
    const spy = stubFetch(
      jsonResponse({ ...view, connections: [] }),
      jsonResponse({ id: connection.id, status: "pending" }),
      jsonResponse(view),
    );
    renderUi(<ConnectionPanel />);
    const user = userEvent.setup();
    await choose("Instituição de origem dos dados", "Instituição sintética");
    await user.type(
      screen.getByRole("textbox", { name: "CPF de teste" }),
      "12345678909",
    );
    await user.click(
      screen.getByRole("checkbox", { name: /Dados de investimento/u }),
    );
    expect(
      screen.getByRole("checkbox", { name: /Li os termos/u }),
    ).toBeRequired();
    await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(spy.mock.calls).toHaveLength(3));
    expect(sentBody(spy, 1)).toEqual({
      institutionId: "institution-synthetic",
      products: ["accounts", "cards"],
      cpf: "12345678909",
      acceptedTerms: true,
    });
    expect(screen.getByRole("textbox", { name: "CPF de teste" })).toHaveValue(
      "",
    );
    expect(
      spy.mock.calls.some(([url]) => String(url).endsWith("/confirm")),
    ).toBe(false);
    expect(
      screen.getByRole("link", { name: "Termos de Uso da Celcoin" }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("drive.google.com/file/d/"),
    );
  });
  it("goes straight to the bank in production and never shows its link", async () => {
    const link = "https://api.polp.com.br/c/synthetic";
    stubFetch(
      jsonResponse({ ...view, mode: "production", connections: [] }),
      jsonResponse({
        id: connection.id,
        status: "pending",
        authorizationUrl: link,
      }),
    );
    const navigate = vi.fn();
    const { container } = renderUi(<ConnectionPanel navigate={navigate} />);
    const user = userEvent.setup();
    await choose("Instituição de origem dos dados", "Instituição sintética");
    await user.type(
      screen.getByRole("textbox", { name: "CPF do titular da conta" }),
      "12345678909",
    );
    await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(link));
    expect(container.innerHTML).not.toContain(link);
  });
  it("explains an authorization that already exists instead of blaming the preview", async () => {
    stubFetch(
      jsonResponse({ ...view, connections: [] }),
      jsonResponse({}, 409),
    );
    renderUi(<ConnectionPanel />);
    const user = userEvent.setup();
    await choose("Instituição de origem dos dados", "Instituição sintética");
    await user.type(
      screen.getByRole("textbox", { name: "CPF de teste" }),
      "12345678909",
    );
    await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /já tem uma autorização ativa/u,
    );
  });
  it("adds a bank connected at the provider and brings everything in, without another question", async () => {
    const linked = {
      ...view,
      mode: "production" as const,
      linkage: "linked" as const,
    };
    const spy = stubFetch(
      jsonResponse({ ...linked, connections: [] }),
      jsonResponse({ id: connection.id, status: "authorised" }),
      jsonResponse(linked),
      jsonResponse(preview),
      jsonResponse(result),
      jsonResponse(linked),
    );
    renderUi(<ConnectionPanel />);
    const user = userEvent.setup();
    await choose("Banco conectado no Pluggy", "Instituição sintética");
    expect(
      screen.queryByRole("textbox", { name: /CPF/u }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Celcoin/u)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: /Estes dados são meus/u }),
    );
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByText(/^Pronto\./u);
    expect(sentBody(spy, 1)).toEqual({
      institutionId: "institution-synthetic",
      products: ["accounts", "cards", "investments"],
      acceptedTerms: true,
    });
    expect(sentBody(spy, 4).selections).toEqual([
      { externalId: "resource-synthetic", localId: null, create: true },
    ]);
    expect(
      screen.getByRole("button", { name: "Desconectar banco" }),
    ).toBeEnabled();
  });
  it("searches institution and organization names without accents", async () => {
    stubFetch(jsonResponse({ ...view, connections: [] }));
    renderUi(<ConnectionPanel />);
    const user = userEvent.setup();
    await user.type(
      await screen.findByRole("textbox", { name: "Buscar instituição" }),
      "organizacao",
    );
    await choose("Instituição de origem dos dados", "Instituição sintética");
    expect(
      screen.getByRole("combobox", { name: "Instituição de origem dos dados" }),
    ).toHaveTextContent("Instituição sintética");
  });
  it("brings in everything at once: new, known before and grouped, but no other currency", async () => {
    const spy = await importAll({
      ...preview,
      resources: [
        account!,
        { ...account!, externalId: "empty", balance: "0.00" },
        { ...account!, externalId: "again", localId: "local-synthetic" },
        {
          ...account!,
          externalId: "card",
          kind: "card",
          terms: { closingDay: 1, dueDay: 8 },
        },
        {
          ...account!,
          externalId: "investments",
          kind: "investment",
          count: 8,
        },
        { ...account!, externalId: "abroad", currency: "USD" },
      ],
    });
    await screen.findByRole("region", { name: "Resultado da sincronização" });
    expect(sentBody(spy, 2)).toEqual({
      revision: preview.revision,
      selections: [
        { externalId: "resource-synthetic", localId: null, create: true },
        { externalId: "empty", localId: null, create: true },
        { externalId: "again", localId: "local-synthetic", create: false },
        { externalId: "card", localId: null, create: true },
        { externalId: "investments", localId: null, create: true },
      ],
    });
    expect(screen.getByText("Duplicidades ignoradas")).toBeVisible();
    expect(screen.getByText(/A cobertura está parcial/u)).toBeVisible();
  });
  it("asks only about what may already be here, and joins it when told", async () => {
    const spy = await showQuestions({
      ...asking,
      resources: [
        ...asking.resources,
        { ...account!, externalId: "other", name: "Outra conta" },
      ],
    });
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Falta só confirmar isto" }),
      ).toHaveFocus(),
    );
    expect(spy.mock.calls).toHaveLength(2);
    expect(screen.queryByText("Outra conta")).toBeNull();
    expect(document.querySelector("[data-zero-state]")).toHaveTextContent(
      "R$ 0,00",
    );
    await choose("Você já tem no Vintilha?", "Minha conta sintética");
    await userEvent.click(finish());
    await screen.findByRole("region", { name: "Resultado da sincronização" });
    expect(sentBody(spy, 2).selections).toEqual([
      {
        externalId: "resource-synthetic",
        localId: "local-synthetic",
        create: false,
      },
      { externalId: "other", localId: null, create: true },
    ]);
  });
  it("creates it when nothing is answered", async () => {
    const spy = await showQuestions();
    await userEvent.click(finish());
    await screen.findByRole("region", { name: "Resultado da sincronização" });
    expect(sentBody(spy, 2).selections).toEqual([
      { externalId: "resource-synthetic", localId: null, create: true },
    ]);
  });
  it("offers one record to a single resource", async () => {
    await showQuestions({
      ...asking,
      resources: [
        ...asking.resources,
        { ...asking.resources[0]!, externalId: "other", name: "Outra conta" },
      ],
    });
    const user = userEvent.setup();
    const [first, second] = screen.getAllByRole("combobox", {
      name: "Você já tem no Vintilha?",
    });
    await user.click(first!);
    await user.click(
      await screen.findByRole("option", { name: "Minha conta sintética" }),
    );
    await user.click(second!);
    expect(await screen.findAllByRole("option")).toHaveLength(1);
  });
  it("asks for the closing and due days the bank did not send", async () => {
    const spy = await showQuestions({
      ...preview,
      resources: [
        {
          ...preview.resources[0]!,
          kind: "card",
          name: "Cartão externo sintético",
        },
      ],
      warnings: ["card-terms-required"],
    });
    expect(finish()).toBeDisabled();
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("spinbutton", { name: "Dia do fechamento" }),
      "15",
    );
    await user.type(
      screen.getByRole("spinbutton", { name: "Dia do vencimento" }),
      "22",
    );
    await user.click(finish());
    await screen.findByRole("region", { name: "Resultado da sincronização" });
    expect(sentBody(spy, 2).selections).toEqual([
      {
        externalId: "resource-synthetic",
        localId: null,
        create: true,
        closingDay: 15,
        dueDay: 22,
      },
    ]);
  });

  it("leaves for later without importing", async () => {
    const spy = await showQuestions();
    await userEvent.click(screen.getByRole("button", { name: "Agora não" }));
    await screen.findByText(/Nada foi importado/u);
    expect(
      screen.queryByRole("heading", { name: "Falta só confirmar isto" }),
    ).not.toBeInTheDocument();
    expect(spy.mock.calls).toHaveLength(2);
  });
  it("blocks import while authorization or revocation is pending", async () => {
    stubFetch(
      jsonResponse({
        ...view,
        connections: [{ ...connection, revokePending: true }],
      }),
    );
    renderUi(<ConnectionPanel selectedId={connection.id} />);
    await screen.findByText(/A revogação ainda não foi confirmada/u);
    expect(
      screen.getByRole("button", { name: "Importar tudo" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Revogar consentimento" }),
    ).toBeEnabled();
  });
  it("shows concrete duplicate and manual-conflict items next to the question", async () => {
    const spy = await showQuestions({
      ...asking,
      issues: [
        {
          resourceId: "resource-synthetic",
          externalId: "duplicate-synthetic",
          date: "2026-11-01",
          description: "Compra sintética candidata",
          reason: "possible-duplicate",
        },
        {
          resourceId: "resource-synthetic",
          externalId: "conflict-synthetic",
          date: "2026-11-02",
          description: "Descrição corrigida sintética",
          reason: "manual-conflict",
        },
      ],
    });
    const issues = screen.getByRole("region", { name: "Itens para revisar" });
    expect(
      within(issues).getByText("Compra sintética candidata"),
    ).toBeVisible();
    expect(
      within(issues).getByText(/Possível duplicidade com um registro local/u),
    ).toBeVisible();
    expect(
      within(issues).getByText("Descrição corrigida sintética"),
    ).toBeVisible();
    expect(
      within(issues).getByText(/Sua edição será preservada/u),
    ).toBeVisible();
    expect(spy.mock.calls).toHaveLength(2);
  });
  it("keeps incomplete review items readable when their date and description are missing", async () => {
    await showQuestions({
      ...asking,
      issues: [
        {
          resourceId: "resource-synthetic",
          externalId: "missing-synthetic",
          date: "",
          description: "",
          reason: "missing-fields",
        },
      ],
    });
    const issues = screen.getByRole("region", { name: "Itens para revisar" });
    expect(within(issues).getByText(/data não informada/u)).toBeVisible();
    expect(within(issues).getByText("Lançamento sem descrição")).toBeVisible();
    expect(
      within(issues).getByText(/Faltam campos necessários/u),
    ).toBeVisible();
  });
  it("renders a very large exact decimal and a long resource name without converting money to Number", async () => {
    const name =
      "Recurso sintético com nome muito extenso e identificador ".padEnd(
        160,
        "X",
      );
    await showQuestions({
      ...asking,
      resources: [
        {
          ...asking.resources[0]!,
          name,
          balance: "987654321098765432109876543210.12",
        },
      ],
    });
    const resource = screen.getByRole("listitem", { name });
    expect(
      within(resource).getByText("R$", { exact: false }).textContent,
    ).toContain("987.654.321.098.765.432.109.876.543.210,12");
    expect(
      within(resource).getByRole("combobox", {
        name: "Você já tem no Vintilha?",
      }),
    ).toBeEnabled();
  });
  it("hides preview balances in privacy mode", async () => {
    stubFetch(
      jsonResponse(view),
      jsonResponse({
        ...asking,
        resources: [{ ...asking.resources[0], balance: "987654321.12" }],
      }),
    );
    renderUi(<ConnectionPanel selectedId={connection.id} />, {
      locale: "en",
      hidden: true,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Import everything" }),
    );
    await screen.findByRole("heading", { name: "Just confirm this" });
    expect(screen.getByText("••••")).toBeVisible();
    expect(document.body).not.toHaveTextContent("987,654,321");
  });
  it("sanitizes provider errors and lets the person import again", async () => {
    await importAll(
      preview,
      jsonResponse({ error: "secret-provider-payload" }, 409),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Os dados mudaram",
    );
    expect(screen.queryByText(/Trazendo seus dados/u)).toBeNull();
    expect(finish()).toBeEnabled();
    expect(document.body).not.toHaveTextContent("secret-provider-payload");
  });
  it("shows the next step when the bank sent nothing yet", async () => {
    const spy = await importAll(
      { ...preview, resources: [] },
      jsonResponse(view),
    );
    expect(await screen.findByText(/ainda não enviou os dados/u)).toBeVisible();
    expect(
      spy.mock.calls.some(([url]) => String(url).endsWith("/confirm")),
    ).toBe(false);
  });
  it("says which account failed instead of announcing success", async () => {
    await importAll(
      preview,
      jsonResponse({
        ...result,
        review: 0,
        failed: 2,
        failedNames: ["Banco sintético · Conta", "Banco sintético · Cartão"],
      }),
      jsonResponse(view),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível importar tudo de: Banco sintético · Conta e Banco sintético · Cartão.",
    );
    expect(screen.queryByText(/^Pronto\./u)).not.toBeInTheDocument();
    expect(screen.queryByText(/A cobertura está parcial/u)).toBeNull();
  });
  it("announces success when nothing failed", async () => {
    await importAll();
    expect(await screen.findByText(/^Pronto\./u)).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("shows a stored failure that has no names", async () => {
    stubFetch(
      jsonResponse({
        ...view,
        connections: [
          {
            ...connection,
            confirmedAt: "2026-11-07T10:00:00Z",
            lastResult: { ...result, failed: 1 },
          },
        ],
      }),
    );
    renderUi(<ConnectionPanel selectedId={connection.id} />, { locale: "en" });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not everything could be imported.",
    );
    expect(screen.getByText(/Coverage is partial/u)).toBeVisible();
  });
  it("synchronizes a confirmed consent without another initial preview", async () => {
    const confirmed = {
      ...view,
      connections: [{ ...connection, confirmedAt: "2026-11-07T10:00:00Z" }],
    };
    const spy = stubFetch(
      jsonResponse(confirmed),
      jsonResponse(result),
      jsonResponse(confirmed),
    );
    const queryClient = new QueryClient();
    queryClient.setQueryData(cachedRead("accounts"), [{ id: "stale" }]);
    queryClient.setQueryData(cachedRead("balances"), [{ balance: "1.00" }]);
    queryClient.setQueryData(cachedRead("ledger"), {
      entries: [],
    });
    renderUi(<ConnectionPanel selectedId={connection.id} />, {
      locale: "en",
      queryClient,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Sync data" }),
    );
    await screen.findByRole("region", { name: "Import result" });
    expect(String(spy.mock.calls[1]![0])).toBe(
      "/api/open-finance/consent-synthetic/sync",
    );
    expect(
      screen.queryByRole("button", { name: "Import everything" }),
    ).not.toBeInTheDocument();
    expect(queryClient.getQueryState(cachedRead("accounts"))).toBeUndefined();
    expect(queryClient.getQueryState(cachedRead("balances"))).toBeUndefined();
    expect(queryClient.getQueryState(cachedRead("ledger"))).toBeUndefined();
  });
  it("asks before revocation and confirms it only after a successful response", async () => {
    const spy = stubFetch(
      jsonResponse(view),
      jsonResponse({}),
      jsonResponse({
        ...view,
        connections: [{ ...connection, status: "revoked" }],
      }),
    );
    renderUi(<ConnectionPanel selectedId={connection.id} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Revogar consentimento" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Revogar consentimento",
    });
    expect(dialog).toHaveTextContent("interrompe o compartilhamento");
    expect(spy.mock.calls).toHaveLength(1);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Confirmar revogação" }),
    );
    await screen.findByText(/Revogação confirmada pelo provedor/u);
    expect(String(spy.mock.calls[1]![0])).toBe(
      "/api/open-finance/consent-synthetic/revoke",
    );
  });
});
