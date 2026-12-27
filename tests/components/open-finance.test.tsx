import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConnectionsPageClient } from "@/modules/open-finance/components/connections-page-client";
import type {
  ConnectionsView,
  ConnectionView,
} from "@/modules/open-finance/read-models/connections";
import type { ImportPreview } from "@/modules/open-finance/read-models/connect-flow";
import type { FinanceResult } from "@/modules/open-finance/ports";
import { jsonResponse, renderUi } from "./render";

const name = "Instituição sintética";
const result: FinanceResult = {
  created: 1,
  associated: 1,
  updated: 0,
  duplicates: 2,
  review: 0,
  failed: 0,
  partial: false,
};
const now = () => new Date().toISOString();
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();
const connection = (patch: Partial<ConnectionView> = {}): ConnectionView => ({
  id: "consent-synthetic",
  institutionId: "institution-synthetic",
  institutionName: name,
  catalogId: null,
  status: "authorised",
  products: ["accounts"],
  partial: false,
  awaitingResources: false,
  revokePending: false,
  acceptedAt: daysAgo(90),
  confirmedAt: null,
  lastConsultedAt: null,
  nextSyncAt: null,
  lastResult: null,
  since: null,
  links: [],
  readings: [],
  ...patch,
});
const confirmed = (patch: Partial<ConnectionView> = {}) =>
  connection({
    confirmedAt: daysAgo(90),
    lastConsultedAt: now(),
    lastResult: result,
    since: daysAgo(80).slice(0, 10),
    links: [{ kind: "account", localId: "local-synthetic", count: 1 }],
    readings: [{ at: now(), entries: 3, review: 0, failed: 0 }],
    ...patch,
  });
const view = (patch: Partial<ConnectionsView> = {}): ConnectionsView => ({
  configured: true,
  mode: "sandbox",
  linkage: "consent",
  institutions: [
    {
      id: "institution-synthetic",
      name,
      type: "personal",
      products: ["accounts", "cards", "investments"],
      organizationName: "Organização sintética",
    },
  ],
  connections: [],
  ...patch,
});
const account: ImportPreview["resources"][number] = {
  externalId: "resource-synthetic",
  kind: "account",
  name: "Conta externa sintética",
  currency: "BRL",
  balance: "1234.56",
  transactions: 2,
  from: "2026-01-02",
};
const preview = (patch: Partial<ImportPreview> = {}): ImportPreview => ({
  id: "consent-synthetic",
  revision: "revision-synthetic",
  queriedAt: now(),
  status: "authorised",
  warnings: [],
  resources: [account],
  ...patch,
});
const mine = [{ id: "local-synthetic", nickname: "Minha conta sintética" }];

type Answer = unknown | Response | (() => unknown);
/** Answers by address, because the entities of the page behind are read at the same time. */
function serve(routes: Record<string, Answer>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://vintilha.test");
      if (url.pathname === "/api/sync/snapshot")
        return jsonResponse({
          cursor: 1,
          collections: Object.fromEntries(
            url.searchParams
              .get("collections")!
              .split(",")
              .map((item) => [item, []]),
          ),
        });
      if (!url.pathname.startsWith("/api/open-finance"))
        return jsonResponse({ cursor: 1, hasMore: false, changes: [] });
      const path = url.pathname.replace(
        /^\/api\/open-finance\/?(?:consent-synthetic\/)?/u,
        "",
      );
      const key = init?.method === "POST" ? path || "create" : "view";
      if (key !== "view")
        calls.push({ path: key, body: JSON.parse(String(init!.body)) });
      const route = routes[key];
      const answer = typeof route === "function" ? route() : route;
      return answer instanceof Response ? answer.clone() : jsonResponse(answer);
    }),
  );
  return calls;
}
const sent = (calls: ReturnType<typeof serve>, path: string) =>
  calls.find((call) => call.path === path)?.body;
const button = (label: string | RegExp) =>
  screen.findByRole("button", { name: label });

/** Opens the flow, picks the bank and stops where the authorization is given. */
async function chooseBank() {
  const user = userEvent.setup();
  await user.click(await button("Conectar banco"));
  await user.click(await button(name));
  await screen.findByRole("heading", { name: "O que o banco envia" });
  return user;
}
async function authorise(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    screen.getByRole("textbox", { name: "CPF de teste" }),
    "12345678909",
  );
  await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
  await user.click(await button("Autorizar no banco"));
}
/** A bank already authorized, whose data is brought in from its page. */
async function bring(routes: Record<string, Answer>, options = {}) {
  const calls = serve({
    view: view({ connections: [connection()] }),
    preview: preview(),
    confirm: result,
    ...routes,
  });
  renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />, options);
  await userEvent.click(await button(/Trazer tudo|Bring everything/u));
  return calls;
}

describe("connected banks", () => {
  it("announces loading, and offers to try again when it cannot be read", async () => {
    let failing = true;
    serve({
      view: () => (failing ? jsonResponse({}, 503) : view()),
    });
    renderUi(<ConnectionsPageClient />);
    expect(screen.getByRole("status")).toHaveTextContent(/./u);
    await screen.findByRole("alert");
    failing = false;
    await userEvent.click(await button("Tentar de novo"));
    await screen.findByRole("heading", { name: "Conecte seu primeiro banco" });
  });
  it.each(["sandbox", "production"] as const)(
    "warns about made-up data only in the sandbox (%s)",
    async (mode) => {
      serve({ view: view({ mode }) });
      renderUi(<ConnectionsPageClient />);
      await button("Conectar banco");
      expect(screen.queryAllByText(/Ambiente de teste/u)).toHaveLength(
        mode === "sandbox" ? 1 : 0,
      );
    },
  );
  it("keeps the page usable without credentials", async () => {
    serve({ view: view({ configured: false }) });
    renderUi(<ConnectionsPageClient />, { locale: "en" });
    await screen.findByRole("heading", {
      name: "Connecting to banks is not working yet",
    });
    expect(
      screen.getByRole("link", { name: "Import a statement" }),
    ).toHaveAttribute("href", "/app/imports/new");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
  it("answers how many banks are up to date and puts the stopped one first", async () => {
    serve({
      view: view({
        connections: [
          confirmed({ id: "fine", institutionName: "Banco em dia" }),
          confirmed({
            id: "stopped",
            institutionName: "Banco parado",
            status: "expired",
            lastConsultedAt: daysAgo(38),
            readings: [],
          }),
        ],
      }),
    });
    renderUi(<ConnectionsPageClient />);
    const anchor = await screen.findByRole("region", { name: "Bancos em dia" });
    expect(anchor).toHaveTextContent("1 de 2");
    expect(anchor).toHaveTextContent("Banco parado: faltam 38 dias");
    const links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")!.includes("consent="));
    expect(links.map((link) => link.getAttribute("aria-label"))).toEqual([
      "Banco parado",
      "Banco em dia",
    ]);
    expect(screen.getByText("Parado")).toBeVisible();
    expect(screen.getByText("3 lançamentos novos hoje")).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Reconectar" })).toHaveLength(
      1,
    );
  });
  it.each([
    [{ status: "pending" }, "Falta autorizar", /^Pedido: hoje/u],
    [{ status: "rejected" }, "Não autorizado", /^Pedido: hoje/u],
    [{}, "Falta importar", /^Autorizado: hoje/u],
  ] as const)(
    "says when it was asked for, for %o",
    async (patch, state, asked) => {
      serve({
        view: view({
          connections: [connection({ ...patch, acceptedAt: now() })],
        }),
      });
      renderUi(<ConnectionsPageClient />);
      expect(await screen.findByText(state)).toBeVisible();
      expect(screen.getAllByText(asked)).toHaveLength(1);
    },
  );
  it("says that a bank does not exist, with the way back", async () => {
    serve({ view: view() });
    renderUi(<ConnectionsPageClient selectedId="other" />);
    await screen.findByRole("heading", { name: "Conexão não encontrada" });
    expect(screen.getByRole("link", { name: "Conexões" })).toHaveAttribute(
      "href",
      "/app/connections",
    );
  });
});

describe("connecting a bank", () => {
  it("requires acceptance, sends every category unless one is removed and forgets the CPF", async () => {
    const calls = serve({
      view: view(),
      create: { id: "consent-synthetic", status: "pending" },
    });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    await user.type(
      screen.getByRole("textbox", { name: "CPF de teste" }),
      "12345678909",
    );
    expect(screen.getByRole("textbox")).toHaveValue("123.456.789-09");
    await user.click(screen.getByRole("checkbox", { name: /Investimentos/u }));
    const go = await button("Autorizar no banco");
    expect(go).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: /Li os termos/u }),
    ).toBeRequired();
    await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
    await user.click(go);
    await screen.findByText(/A autorização ainda está pendente/u);
    expect(sent(calls, "create")).toEqual({
      institutionId: "institution-synthetic",
      products: ["accounts", "cards"],
      cpf: "12345678909",
      acceptedTerms: true,
    });
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(sent(calls, "confirm")).toBeUndefined();
  });
  it("keeps the legal texts of the partner within reach", async () => {
    serve({ view: view({ mode: "production" }) });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    expect(screen.getByRole("link", { name: "termos" })).toHaveAttribute(
      "href",
      expect.stringContaining("drive.google.com/file/d/"),
    );
    await user.click(screen.getByText("Saiba mais"));
    expect(screen.getByText(/Finalidade no Vintilha/u)).toBeVisible();
    expect(screen.getByText(/Prazo indeterminado/u)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Compliance e Regulatório" }),
    ).toHaveAttribute("href", expect.stringContaining("celcoin.com.br"));
  });
  it("goes straight to the bank in production and never shows its link", async () => {
    const link = "https://api.polp.com.br/c/synthetic";
    serve({
      view: view({ mode: "production" }),
      create: {
        id: "consent-synthetic",
        status: "pending",
        authorizationUrl: link,
      },
    });
    const navigate = vi.fn();
    renderUi(<ConnectionsPageClient navigate={navigate} />);
    const user = await chooseBank();
    await user.type(
      screen.getByRole("textbox", { name: "CPF do titular da conta" }),
      "12345678909",
    );
    await user.click(screen.getByRole("checkbox", { name: /Li os termos/u }));
    await user.click(await button("Autorizar no banco"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(link));
    expect(document.body.innerHTML).not.toContain(link);
  });
  it("explains an authorization that already exists", async () => {
    serve({ view: view(), create: jsonResponse({}, 409) });
    renderUi(<ConnectionsPageClient />);
    await authorise(await chooseBank());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /já tem uma autorização ativa/u,
    );
  });
  it("brings in a bank connected at the provider without CPF nor another question", async () => {
    const calls = serve({
      view: view({ mode: "production", linkage: "linked" }),
      create: { id: "consent-synthetic", status: "authorised" },
      preview: preview(),
      confirm: result,
    });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Celcoin/u)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: /Os dados são meus/u }),
    );
    await user.click(await button("Trazer dados"));
    await screen.findByRole("heading", { name: "Banco conectado" });
    expect(sent(calls, "create")).toEqual({
      institutionId: "institution-synthetic",
      products: ["accounts", "cards", "investments"],
      acceptedTerms: true,
    });
    expect(sent(calls, "confirm")).toEqual({
      revision: "revision-synthetic",
      selections: [
        { externalId: "resource-synthetic", localId: null, create: true },
      ],
    });
  });
  it("connects another bank while the ones from the provider are already here", async () => {
    serve({
      view: view({
        mode: "production",
        linkage: "linked",
        connections: [
          confirmed({ institutionId: "other", status: "expired" }),
          confirmed({ id: "second", institutionId: "second" }),
        ],
      }),
    });
    renderUi(<ConnectionsPageClient />);
    await userEvent.click(await button("Conectar banco"));
    await screen.findByRole("heading", { name: "Qual banco?" });
    expect(await button(name)).toBeVisible();
  });
  it("searches the organization without accents, and offers the statement when nothing is found", async () => {
    serve({ view: view() });
    renderUi(<ConnectionsPageClient />);
    const user = userEvent.setup();
    await user.click(await button("Conectar banco"));
    const search = await screen.findByRole("searchbox", {
      name: "Buscar banco",
    });
    await user.type(search, "organizacao");
    expect(await button(name)).toBeVisible();
    await user.type(search, "xyz");
    expect(screen.getByText("Nenhum banco com esse nome.")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Importe o extrato" }),
    ).toHaveAttribute("href", "/app/imports/new");
  });
  it("goes back to the choice of the bank", async () => {
    serve({ view: view() });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    await user.click(await button("Voltar uma etapa"));
    await screen.findByRole("heading", { name: "Qual banco?" });
  });
  it("looks at the bank again, and only then asks for a new authorization", async () => {
    const calls = serve({
      view: view({ connections: [connection({ status: "pending" })] }),
      refresh: { status: "pending" },
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />);
    await userEvent.click(await button("Continuar"));
    await screen.findByText(/O banco ainda não confirmou/u);
    expect(await button("Autorizar no banco")).toBeDisabled();
    expect(calls.map(({ path }) => path)).toEqual(["refresh"]);
  });
});

describe("bringing the data in", () => {
  it("closes the sum of what arrived and says since when", async () => {
    await bring({
      preview: preview({
        resources: [
          account,
          {
            ...account,
            externalId: "card",
            kind: "card",
            balance: "234.56",
            terms: { closingDay: 1, dueDay: 8 },
          },
        ],
      }),
    });
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("heading", { name: "Banco conectado" });
    expect(dialog).toHaveTextContent(/Neste banco\s*R\$\s*1\.000,00/u);
    expect(dialog).toHaveTextContent("4 lançamentos, desde 2 de jan");
  });
  it("adds nothing up when the bank left a value out", async () => {
    await bring({
      preview: preview({ resources: [{ ...account, balance: null }] }),
    });
    await screen.findByRole("heading", { name: "Banco conectado" });
    expect(screen.queryByText("Neste banco")).not.toBeInTheDocument();
    expect(screen.getByText("1 conta")).toBeVisible();
  });
  it("asks only about what may already be here, and joins it when told", async () => {
    const calls = await bring({
      preview: preview({
        resources: [
          { ...account, candidates: mine },
          { ...account, externalId: "other", name: "Outra conta" },
        ],
      }),
    });
    const heading = await screen.findByRole("heading", {
      name: "Você já tem esta conta aqui?",
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(sent(calls, "confirm")).toBeUndefined();
    expect(screen.queryByText("Outra conta")).toBeNull();
    await userEvent.click(await button(/Sim: Minha conta sintética/u));
    await screen.findByRole("heading", { name: "Banco conectado" });
    expect(sent(calls, "confirm")!.selections).toEqual([
      {
        externalId: "resource-synthetic",
        localId: "local-synthetic",
        create: false,
      },
      { externalId: "other", localId: null, create: true },
    ]);
  });
  it("asks for the days the bank did not send, one at a time, and lets one go back", async () => {
    const calls = await bring({
      preview: preview({
        resources: [
          { ...account, candidates: mine },
          { ...account, externalId: "card", kind: "card", name: "Cartão X" },
        ],
      }),
    });
    const user = userEvent.setup();
    await user.click(await button(/Não, é outra/u));
    await screen.findByRole("heading", {
      name: "Quais são os dias do cartão?",
    });
    await user.click(await button("Voltar uma etapa"));
    await user.click(await button(/Não, é outra/u));
    const dialog = screen.getByRole("dialog");
    const go = await within(dialog).findByRole("button", {
      name: "Trazer tudo",
    });
    expect(go).toBeDisabled();
    await user.click(await button("Dia 15"));
    await user.click(await button("Dia 22"));
    await user.click(go);
    await screen.findByRole("heading", { name: "Banco conectado" });
    expect(sent(calls, "confirm")!.selections).toEqual([
      { externalId: "resource-synthetic", localId: null, create: true },
      {
        externalId: "card",
        localId: null,
        create: true,
        closingDay: 15,
        dueDay: 22,
      },
    ]);
  });
  it("imports nothing when it is closed at a question", async () => {
    const calls = await bring({
      preview: preview({ resources: [{ ...account, candidates: mine }] }),
    });
    await screen.findByRole("heading", {
      name: "Você já tem esta conta aqui?",
    });
    await userEvent.click(await button("Fechar"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(sent(calls, "confirm")).toBeUndefined();
    expect(await button("Trazer tudo")).toBeEnabled();
  });
  it("shows what was left out, each with its reason, even without date and description", async () => {
    const issue = {
      resourceId: "resource-synthetic",
      date: "2026-11-01",
      description: "Compra sintética candidata",
    };
    await bring({
      preview: preview({
        issues: [
          { ...issue, externalId: "a", reason: "possible-duplicate" },
          { ...issue, externalId: "b", reason: "manual-conflict" },
          {
            ...issue,
            externalId: "c",
            date: "",
            description: "",
            reason: "missing-fields",
          },
        ],
      }),
    });
    await userEvent.click(await button("Ver 3 de fora"));
    await screen.findByRole("heading", { name: "O que ficou de fora" });
    expect(
      screen.getByText(/Possível duplicidade com um registro local/u),
    ).toBeVisible();
    expect(screen.getByText(/Sua edição será preservada/u)).toBeVisible();
    expect(screen.getByText("Lançamento sem descrição")).toBeVisible();
    expect(screen.getByText(/data não informada/u)).toBeVisible();
  });
  it("writes a very large exact decimal and a long name without losing digits", async () => {
    const long = "Recurso sintético com nome muito extenso ".padEnd(160, "X");
    await bring({
      preview: preview({
        resources: [
          {
            ...account,
            name: long,
            balance: "987654321098765432109876543210.12",
            candidates: mine,
          },
        ],
      }),
    });
    expect(await screen.findByText(long)).toBeVisible();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "987.654.321.098.765.432.109.876.543.210,12",
    );
  });
  it("hides every value in privacy mode", async () => {
    await bring({ preview: preview() }, { locale: "en", hidden: true });
    await screen.findByRole("heading", { name: "Bank connected" });
    expect(screen.getAllByText("••••").length).toBeGreaterThan(0);
    expect(document.body).not.toHaveTextContent("1,234");
  });
  it("sanitizes provider errors and brings the data in again", async () => {
    let refused = true;
    await bring({
      confirm: () =>
        refused
          ? jsonResponse({ error: "secret-provider-payload" }, 409)
          : result,
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Os dados mudaram",
    );
    expect(document.body).not.toHaveTextContent("secret-provider-payload");
    refused = false;
    await userEvent.click(await button("Tentar de novo"));
    await screen.findByRole("heading", { name: "Banco conectado" });
  });
  it("shows the next step when the bank sent nothing yet", async () => {
    const calls = await bring({ preview: preview({ resources: [] }) });
    expect(await screen.findByText(/ainda não enviou os dados/u)).toBeVisible();
    expect(sent(calls, "confirm")).toBeUndefined();
  });
  it("says which account failed instead of announcing success", async () => {
    await bring({
      confirm: {
        ...result,
        failed: 2,
        failedNames: ["Banco sintético · Conta", "Banco sintético · Cartão"],
      },
    });
    await screen.findByRole("heading", { name: "Nem tudo chegou" });
    expect(
      within(screen.getByRole("dialog")).getByRole("alert"),
    ).toHaveTextContent(
      "Não foi possível importar tudo de: Banco sintético · Conta e Banco sintético · Cartão.",
    );
  });
});

describe("one bank", () => {
  it("shows a stored failure that has no names", async () => {
    serve({
      view: view({
        connections: [
          confirmed({
            lastResult: { ...result, failed: 1 },
            readings: [{ at: now(), entries: 0, review: 0, failed: 1 }],
          }),
        ],
      }),
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />, {
      locale: "en",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not everything could be imported.",
    );
    expect(screen.getByText("The bank could not be read")).toBeVisible();
  });
  it("dates each value and tells why, when the bank stopped", async () => {
    serve({
      view: view({
        connections: [
          confirmed({
            status: "expired",
            lastConsultedAt: "2025-11-18T23:00:00.000Z",
            readings: [
              {
                at: "2025-11-19T23:00:00.000Z",
                entries: 0,
                review: 0,
                failed: 1,
              },
            ],
          }),
        ],
      }),
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />);
    await screen.findByText("O banco pediu nova confirmação");
    expect(screen.getByRole("region", { name: "Dados até" })).toHaveTextContent(
      "18 de novembro",
    );
    expect(await button("Reconectar")).toBeEnabled();
  });
  it("reads it again in one tap and says what came", async () => {
    const calls = serve({
      view: view({ connections: [confirmed()] }),
      sync: result,
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />, {
      toaster: true,
    });
    await userEvent.click(await button("Atualizar agora"));
    await screen.findByText("Atualizado. 3 lançamentos novos.");
    expect(calls.map(({ path }) => path)).toEqual(["sync"]);
  });
  it("says that the bank asked again when the reading is refused", async () => {
    serve({
      view: view({ connections: [confirmed()] }),
      sync: jsonResponse({}, 409),
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />);
    await userEvent.click(await button("Atualizar agora"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O banco pediu uma nova autorização.",
    );
  });
  it("offers no reading while the disconnection is pending, only to disconnect again", async () => {
    serve({
      view: view({ connections: [confirmed({ revokePending: true })] }),
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />);
    await screen.findByText(/ainda não confirmou a desconexão/u);
    expect(
      screen.queryByRole("button", { name: "Atualizar agora" }),
    ).not.toBeInTheDocument();
    expect(await button("Desconectar")).toBeEnabled();
  });
  it("asks before disconnecting and confirms it only after the answer", async () => {
    let status: ConnectionView["status"] = "authorised";
    const calls = serve({
      view: () => view({ connections: [confirmed({ status })] }),
      revoke: () => {
        status = "revoked";
        return {};
      },
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />, {
      toaster: true,
    });
    await userEvent.click(await button("Desconectar"));
    const dialog = screen.getByRole("dialog", { name: "Desconectar" });
    expect(dialog).toHaveTextContent("O histórico importado permanece");
    expect(calls).toHaveLength(0);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Desconectar" }),
    );
    await screen.findByText("Banco desconectado. O histórico foi mantido.");
    expect(calls.map(({ path }) => path)).toEqual(["revoke"]);
    expect(await button("Conectar de novo")).toBeEnabled();
  });
  it("keeps the confirmation open when the bank did not answer", async () => {
    serve({
      view: view({ connections: [confirmed()] }),
      revoke: jsonResponse({}, 503),
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />);
    await userEvent.click(await button("Desconectar"));
    const dialog = screen.getByRole("dialog", { name: "Desconectar" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Desconectar" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Tente de novo",
    );
  });
});
