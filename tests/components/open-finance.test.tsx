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
  accounts: [
    {
      id: "local-synthetic",
      nickname: "Minha conta sintética",
      currency: "BRL",
    },
  ],
  cards: [],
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
      transactions: 3,
      pending: 1,
      from: "2026-10-01",
      to: "2026-11-07",
    },
  ],
};
async function choose(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("combobox", { name: label }));
  await user.click(await screen.findByRole("option", { name: option }));
}
async function showPreview(extra = preview) {
  const spy = stubFetch(
    jsonResponse(view),
    jsonResponse(extra),
    jsonResponse(result),
    jsonResponse(view),
  );
  renderUi(<ConnectionPanel selectedId={connection.id} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Consultar prévia" }),
  );
  await screen.findByRole("heading", { name: "Prévia da primeira importação" });
  return spy;
}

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
  it("requires explicit terms acceptance, sends only chosen products and clears the transient CPF", async () => {
    const spy = stubFetch(
      jsonResponse({ ...view, connections: [] }),
      jsonResponse({ id: connection.id, status: "authorised" }),
      jsonResponse(view),
    );
    renderUi(<ConnectionPanel />);
    const user = userEvent.setup();
    await choose("Instituição de origem dos dados", "Instituição sintética");
    await user.type(
      screen.getByRole("textbox", { name: "CPF de teste" }),
      "12345678909",
    );
    expect(
      screen.getByRole("checkbox", { name: /Li os termos/u }),
    ).toBeRequired();
    await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByText(/Consentimento criado/u);
    expect(sentBody(spy, 1)).toEqual({
      institutionId: "institution-synthetic",
      products: ["accounts"],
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
  it("adds a bank connected at the provider without asking for a CPF", async () => {
    const linked = {
      ...view,
      mode: "production" as const,
      linkage: "linked" as const,
    };
    const spy = stubFetch(
      jsonResponse({ ...linked, connections: [] }),
      jsonResponse({ id: connection.id, status: "authorised" }),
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
    await screen.findByText(/Banco adicionado/u);
    expect(sentBody(spy, 1)).toEqual({
      institutionId: "institution-synthetic",
      products: ["accounts"],
      acceptedTerms: true,
    });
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
  it("presents a read-only preview, neutral missing balance and moves keyboard focus to it", async () => {
    const spy = await showPreview();
    expect(
      screen.getByRole("button", { name: "Confirmar importação" }),
    ).toBeDisabled();
    expect(
      screen.getByText(/Nenhum registro financeiro será criado/u),
    ).toBeVisible();
    expect(
      screen.getByText("3 lançamentos efetivados · 1 pendentes"),
    ).toBeVisible();
    expect(screen.getByText(/Saldo não informado/u)).toBeVisible();
    expect(screen.getByText(/Última consulta local:/u)).toHaveTextContent(
      "2026",
    );
    expect(document.querySelector("[data-zero-state]")).toHaveTextContent(
      "R$ 0,00",
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Prévia da primeira importação" }),
      ).toHaveFocus(),
    );
    expect(spy.mock.calls).toHaveLength(2);
  });
  it("associates a resource with a local record only after explicit confirmation", async () => {
    const spy = await showPreview();
    await choose("Destino de Conta externa sintética", "Minha conta sintética");
    expect(spy.mock.calls).toHaveLength(2);
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar importação" }),
    );
    await screen.findByRole("region", { name: "Resultado da sincronização" });
    expect(sentBody(spy, 2)).toEqual({
      revision: "revision-synthetic",
      selections: [
        {
          externalId: "resource-synthetic",
          localId: "local-synthetic",
          create: false,
        },
      ],
    });
    expect(screen.getByText("Duplicidades ignoradas")).toBeVisible();
    expect(screen.getByText(/A cobertura está parcial/u)).toBeVisible();
  });
  it("can create a local record and omits resources the person did not select", async () => {
    const spy = await showPreview({
      ...preview,
      resources: [
        ...preview.resources,
        {
          ...preview.resources[0]!,
          externalId: "second-resource-synthetic",
          name: "Outra conta sintética",
        },
      ],
    });
    await choose(
      "Destino de Conta externa sintética",
      "Criar novo registro local",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar importação" }),
    );
    await screen.findByRole("region", { name: "Resultado da sincronização" });
    expect(sentBody(spy, 2)).toEqual({
      revision: preview.revision,
      selections: [
        { externalId: "resource-synthetic", localId: null, create: true },
      ],
    });
  });
  it("requires explicit closing and due days before creating a card", async () => {
    const spy = await showPreview({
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
    await choose(
      "Destino de Cartão externo sintético",
      "Criar novo registro local",
    );
    expect(
      screen.getByRole("button", { name: "Confirmar importação" }),
    ).toBeDisabled();
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("spinbutton", { name: "Dia do fechamento" }),
      "15",
    );
    await user.type(
      screen.getByRole("spinbutton", { name: "Dia do vencimento" }),
      "22",
    );
    await user.click(
      screen.getByRole("button", { name: "Confirmar importação" }),
    );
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

  it("cancels the preview with explicit consent retention and no import request", async () => {
    const spy = await showPreview();
    await userEvent.click(
      screen.getByRole("button", {
        name: "Cancelar prévia e manter consentimento",
      }),
    );
    await screen.findByText(/Prévia cancelada/u);
    expect(
      screen.queryByRole("heading", { name: "Prévia da primeira importação" }),
    ).not.toBeInTheDocument();
    expect(spy.mock.calls).toHaveLength(2);
  });
  it("distinguishes source balance, provider update and local query times", async () => {
    await showPreview({
      ...preview,
      resources: [
        {
          ...preview.resources[0]!,
          balanceAt: "2026-11-01T12:00:00Z",
          providerUpdatedAt: "2026-11-06T10:30:00Z",
        },
      ],
    });
    expect(screen.getByText(/Data do saldo na origem:/u)).toBeVisible();
    expect(
      screen.getByText(/Atualização do recurso no provedor:/u),
    ).toBeVisible();
    expect(screen.getByText(/Consulta de/u)).toHaveTextContent("2026");
  });
  it("keeps an investment source reference date on its calendar day without inventing a time", async () => {
    await showPreview({
      ...preview,
      resources: [{ ...preview.resources[0]!, balanceAt: "2026-11-01" }],
    });
    expect(screen.getByText(/Data do saldo na origem:/u)).toHaveTextContent(
      "1 de nov. de 2026",
    );
    expect(screen.getByText(/Data do saldo na origem:/u)).not.toHaveTextContent(
      "21:00",
    );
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
      screen.getByRole("button", { name: "Consultar prévia" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Revogar consentimento" }),
    ).toBeEnabled();
  });
  it("shows transaction estimates and concrete duplicate and manual-conflict review items before confirmation", async () => {
    const spy = await showPreview({
      ...preview,
      resources: [
        {
          ...preview.resources[0]!,
          estimated: { create: 2, update: 1, duplicates: 3, review: 2 },
        },
      ],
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
    const resource = screen.getByRole("region", {
      name: "Conta externa sintética",
    });
    expect(
      within(resource).getByText("Novos").nextElementSibling,
    ).toHaveTextContent("2");
    expect(
      within(resource).getByText("Atualizações").nextElementSibling,
    ).toHaveTextContent("1");
    expect(
      within(resource).getByText("Duplicidades reconhecidas")
        .nextElementSibling,
    ).toHaveTextContent("3");
    expect(
      within(resource).getByText("Para revisão").nextElementSibling,
    ).toHaveTextContent("2");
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
    expect(
      screen.getByRole("button", { name: "Confirmar importação" }),
    ).toBeDisabled();
  });
  it("replaces a planned resource creation with an association when an existing local account is selected", async () => {
    await showPreview({
      ...preview,
      resources: [
        {
          ...preview.resources[0]!,
          estimated: { create: 2, update: 0, duplicates: 0, review: 0 },
        },
      ],
    });
    await choose("Destino de Conta externa sintética", "Minha conta sintética");
    const resource = screen.getByRole("region", {
      name: "Conta externa sintética",
    });
    expect(
      within(resource).getByText("Novos").nextElementSibling,
    ).toHaveTextContent("1");
    expect(
      within(resource).getByText("Associações").nextElementSibling,
    ).toHaveTextContent("1");
    await choose(
      "Destino de Conta externa sintética",
      "Criar novo registro local",
    );
    expect(
      within(resource).getByText("Novos").nextElementSibling,
    ).toHaveTextContent("2");
    expect(
      within(resource).getByText("Associações").nextElementSibling,
    ).toHaveTextContent("0");
  });
  it("keeps incomplete review items readable when their date and description are missing", async () => {
    await showPreview({
      ...preview,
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
    await showPreview({
      ...preview,
      resources: [
        {
          ...preview.resources[0]!,
          name,
          balance: "987654321098765432109876543210.12",
          balanceAt: null,
          providerUpdatedAt: null,
        },
      ],
    });
    const resource = screen.getByRole("region", { name });
    expect(
      within(resource).getByText("R$", { exact: false }).textContent,
    ).toContain("987.654.321.098.765.432.109.876.543.210,12");
    expect(
      within(resource).getByRole("combobox", { name: `Destino de ${name}` }),
    ).toBeEnabled();
  });
  it("hides preview balances in privacy mode", async () => {
    stubFetch(
      jsonResponse(view),
      jsonResponse({
        ...preview,
        resources: [{ ...preview.resources[0], balance: "987654321.12" }],
      }),
    );
    renderUi(<ConnectionPanel selectedId={connection.id} />, {
      locale: "en",
      hidden: true,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Request preview" }),
    );
    await screen.findByRole("heading", { name: "Initial import preview" });
    expect(screen.getByText("••••")).toBeVisible();
    expect(document.body).not.toHaveTextContent("987,654,321");
  });
  it("sanitizes provider errors and offers a new preview for a stale confirmation", async () => {
    stubFetch(
      jsonResponse(view),
      jsonResponse(preview),
      jsonResponse({ error: "secret-provider-payload" }, 409),
    );
    renderUi(<ConnectionPanel selectedId={connection.id} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Consultar prévia" }),
    );
    await choose(
      "Destino de Conta externa sintética",
      "Criar novo registro local",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar importação" }),
    );
    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent("A prévia mudou");
    expect(document.body).not.toHaveTextContent("secret-provider-payload");
  });
  it("shows the next step when resources are not ready", async () => {
    await showPreview({ ...preview, resources: [], warnings: ["not-ready"] });
    expect(
      screen.getByText(/Os recursos ainda não estão prontos/u),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Confirmar importação" }),
    ).toBeDisabled();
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
      screen.queryByRole("button", { name: "Request preview" }),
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
