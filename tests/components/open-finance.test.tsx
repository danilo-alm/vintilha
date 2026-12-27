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
  itemHint: "9b41",
  institutionName: name,
  catalogId: null,
  status: "authorised",
  partial: false,
  awaitingResources: false,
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
  keys: { hint: "3f2a", refusedAt: null },
  testOnly: false,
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
      const method = init?.method ?? "GET";
      const key =
        method === "GET"
          ? "view"
          : method === "DELETE"
            ? "remove-keys"
            : path || "link";
      if (key !== "view")
        calls.push({
          path: key,
          body: init!.body ? JSON.parse(String(init!.body)) : {},
        });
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

const itemId = "c3a8e2d4-61b7-4f05-8e9a-0d52f7c49b41";
const field = (label: string) => screen.findByLabelText(label);
/** From the page of a person without banks to the place of the identifier. */
async function chooseBank() {
  const user = userEvent.setup();
  await user.click(await button("Nubank"));
  await screen.findByRole("heading", { name: "Cole o ID do banco" });
  return user;
}
/** A bank already added, whose data is brought in from its page. */
async function bring(routes: Record<string, Answer>, options = {}) {
  const calls = serve({
    view: view({ connections: [connection()] }),
    preview: preview(),
    confirm: result,
    ...routes,
  });
  renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />, options);
  await userEvent.click(
    await button(/Trazer tudo|Bring everything|Verificar de novo/u),
  );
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
    await screen.findByRole("heading", {
      name: "Conecte seus bancos no Pluggy",
    });
  });
  it.each([true, false])(
    "says that only test banks come in only where it is so (%s)",
    async (testOnly) => {
      serve({ view: view({ testOnly }) });
      renderUi(<ConnectionsPageClient />);
      await button("Buscar outro banco");
      expect(screen.queryAllByText(/instalação de teste/u)).toHaveLength(
        testOnly ? 1 : 0,
      );
    },
  );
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
    expect(
      screen.getAllByRole("button", { name: "Verificar de novo" }),
    ).toHaveLength(1);
  });
  it.each([
    [{ status: "pending" }, "Falta confirmar"],
    [{}, "Falta importar"],
  ] as const)("says when it was added, for %o", async (patch, state) => {
    serve({
      view: view({
        connections: [connection({ ...patch, acceptedAt: now() })],
      }),
    });
    renderUi(<ConnectionsPageClient />);
    expect(await screen.findByText(state)).toBeVisible();
    expect(screen.getAllByText(/^Adicionado: hoje/u)).toHaveLength(1);
  });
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

describe("the keys of the person", () => {
  it("asks for both before anything else, and keeps none of them on the page", async () => {
    let keys: ConnectionsView["keys"] = null;
    let outcome = "refused";
    const calls = serve({
      view: () => view({ keys }),
      keys: () => {
        if (outcome === "saved") keys = { hint: "3f2a", refusedAt: null };
        return { outcome };
      },
    });
    renderUi(<ConnectionsPageClient />);
    const user = userEvent.setup();
    const secret = await field("Client Secret");
    expect(secret).toHaveAttribute("type", "password");
    expect(await button("Salvar chaves")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Nubank" })).toBeNull();
    await user.type(await field("Client ID"), "synthetic-client-3f2a");
    await user.type(secret, " synthetic-secret ");
    await user.click(await button("Salvar chaves"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O Pluggy não aceitou estas chaves",
    );
    expect(secret).toHaveAttribute("aria-invalid", "true");
    outcome = "saved";
    await user.click(await button("Salvar chaves"));
    await screen.findByText("Client ID termina em 3f2a.");
    expect(sent(calls, "keys")).toEqual({
      clientId: "synthetic-client-3f2a",
      clientSecret: "synthetic-secret",
    });
    expect(document.body.innerHTML).not.toContain("synthetic-secret");
    expect(await button("Nubank")).toBeEnabled();
  });
  it("does not say they are wrong when Pluggy could not be asked", async () => {
    serve({ view: view({ keys: null }), keys: jsonResponse({}, 503) });
    renderUi(<ConnectionsPageClient />);
    const user = userEvent.setup();
    await user.type(await field("Client ID"), "a");
    await user.type(await field("Client Secret"), "b");
    await user.click(await button("Salvar chaves"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nada foi salvo",
    );
    expect(await field("Client Secret")).toHaveValue("b");
  });
  it("pastes in one tap, and leaves the keyboard when the browser refuses", async () => {
    serve({ view: view({ keys: null }) });
    const user = userEvent.setup();
    const read = vi
      .spyOn(navigator.clipboard, "readText")
      .mockResolvedValueOnce(" synthetic-client ")
      .mockRejectedValueOnce(new Error("denied"));
    renderUi(<ConnectionsPageClient />);
    await user.click(await button("Colar: Client ID"));
    expect(await field("Client ID")).toHaveValue("synthetic-client");
    expect(
      screen.queryByRole("button", { name: "Colar: Client ID" }),
    ).toBeNull();
    await user.click(await button("Colar: Client Secret"));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Colar: Client Secret" }),
      ).toBeNull(),
    );
    expect(await field("Client Secret")).toHaveFocus();
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("tells how they are without the secret, and removes them only when confirmed", async () => {
    let keys: ConnectionsView["keys"] = { hint: "3f2a", refusedAt: null };
    const calls = serve({
      view: () => view({ keys, connections: [confirmed()] }),
      "remove-keys": () => {
        keys = null;
        return { removed: true };
      },
    });
    renderUi(<ConnectionsPageClient />, { toaster: true });
    const user = userEvent.setup();
    await user.click(await button("Chaves do Pluggy"));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("heading", {
      name: "Suas chaves estão funcionando",
    });
    expect(dialog).toHaveTextContent("Termina em 3f2a");
    expect(dialog).toHaveTextContent(/Bancos que usam\s*1/u);
    await user.click(await button("Remover"));
    expect(dialog).toHaveTextContent("O que já veio continua aqui");
    expect(calls).toHaveLength(0);
    await user.click(await button("Remover chaves"));
    await screen.findByText("Chaves removidas.");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Faltam suas chaves do Pluggy",
    );
    expect(
      screen.queryByRole("button", { name: "Adicionar banco" }),
    ).toBeNull();
  });
  it("says that every bank stopped when Pluggy refuses them, with one way out", async () => {
    serve({
      view: view({
        keys: { hint: "3f2a", refusedAt: "2026-12-23T12:00:00.000Z" },
        connections: [confirmed()],
      }),
    });
    renderUi(<ConnectionsPageClient />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("O Pluggy recusou suas chaves");
    expect(alert).toHaveTextContent(/pararam em 23 de dez/u);
    expect(
      screen.getByRole("region", { name: "Bancos em dia" }),
    ).toHaveTextContent(/0 de 1.*Nenhum banco é lido sem as chaves/u);
    expect(screen.queryByRole("button", { name: /Verificar/u })).toBeNull();
    await userEvent.click(await button("Trocar chaves"));
    await screen.findByRole("heading", { name: "Novas chaves do Pluggy" });
  });
});

describe("adding a bank", () => {
  it("sends the bank and the identifier in what was pasted, and asks nothing else", async () => {
    const calls = serve({
      view: view(),
      link: { outcome: "linked", id: "consent-synthetic" },
      preview: preview(),
      confirm: result,
    });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    expect(await button("Trazer dados")).toBeDisabled();
    expect(
      screen.getAllByRole("link", { name: "Abrir o Pluggy" }).at(-1),
    ).toHaveAttribute("href", "https://passport.pluggy.ai");
    await user.type(await field("ID do banco no Pluggy"), `ID: ${itemId}`);
    await user.click(await button("Trazer dados"));
    await screen.findByRole("heading", { name: "Banco adicionado" });
    expect(sent(calls, "link")).toEqual({
      bank: { institutionId: "nubank" },
      itemId,
    });
    expect(sent(calls, "confirm")).toEqual({
      revision: "revision-synthetic",
      selections: [
        { externalId: "resource-synthetic", localId: null, create: true },
      ],
    });
    await user.click(await button("Adicionar outro"));
    await screen.findByRole("heading", { name: "Qual banco?" });
  });
  it("tells that the identifier is not whole without asking the server", async () => {
    const calls = serve({ view: view() });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    await user.type(await field("ID do banco no Pluggy"), itemId.slice(0, 20));
    await user.click(await button("Trazer dados"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este ID está incompleto",
    );
    expect(calls).toHaveLength(0);
  });
  it.each([
    [{ outcome: "not-found" }, "O Pluggy não achou este ID"],
    [{ outcome: "taken", bank: "Itaú" }, "já está em uso aqui: Itaú"],
    [{ outcome: "test-only" }, "bancos de teste do Pluggy"],
    [{ outcome: "refused" }, "O Pluggy recusou suas chaves"],
  ])("explains %o beside the field", async (answer, text) => {
    const calls = serve({ view: view(), link: answer });
    renderUi(<ConnectionsPageClient />);
    const user = await chooseBank();
    await user.type(await field("ID do banco no Pluggy"), itemId);
    await user.click(await button("Trazer dados"));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(await field("ID do banco no Pluggy")).toHaveValue(itemId);
    expect(sent(calls, "preview")).toBeUndefined();
  });
  it("takes a bank outside the list by the name typed, and goes back to the choice", async () => {
    const calls = serve({ view: view(), link: { outcome: "not-found" } });
    renderUi(<ConnectionsPageClient />);
    const user = userEvent.setup();
    await user.click(await button("Buscar outro banco"));
    const search = await screen.findByRole("searchbox", {
      name: "Buscar banco",
    });
    await user.type(search, "Zz Sintético");
    expect(
      within(screen.getByRole("dialog")).getByRole("link", {
        name: "Importe o extrato",
      }),
    ).toHaveAttribute("href", "/app/imports/new");
    await user.click(await button(/Usar “Zz Sintético”/u));
    await user.click(await button("Voltar uma etapa"));
    await user.click(await button(/Usar “Zz Sintético”/u));
    await user.type(await field("ID do banco no Pluggy"), itemId);
    await user.click(await button("Trazer dados"));
    await screen.findByRole("alert");
    expect(sent(calls, "link")!.bank).toEqual({ name: "Zz Sintético" });
  });
  it("sends the person to Pluggy when the bank still waits for them", async () => {
    const calls = await bring({
      view: view({ connections: [connection({ status: "pending" })] }),
      preview: jsonResponse({}, 409),
    });
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "O banco pediu nova confirmação",
    );
    expect(
      within(dialog).getByRole("link", { name: "Abrir o Pluggy" }),
    ).toBeVisible();
    expect(calls.map(({ path }) => path)).toEqual(["preview"]);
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
    await within(dialog).findByRole("heading", { name: "Banco adicionado" });
    expect(dialog).toHaveTextContent(/Neste banco\s*R\$\s*1\.000,00/u);
    expect(dialog).toHaveTextContent("4 lançamentos, desde 2 de jan");
  });
  it("adds nothing up when the bank left a value out", async () => {
    await bring({
      preview: preview({ resources: [{ ...account, balance: null }] }),
    });
    await screen.findByRole("heading", { name: "Banco adicionado" });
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
    await screen.findByRole("heading", { name: "Banco adicionado" });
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
    await screen.findByRole("heading", { name: "Banco adicionado" });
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
    await screen.findByRole("heading", { name: "Bank added" });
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
    await screen.findByRole("heading", { name: "Banco adicionado" });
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
    expect(
      await screen.findAllByText("O banco pediu nova confirmação"),
    ).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Dados até" })).toHaveTextContent(
      "18 de novembro",
    );
    expect(await button("Verificar de novo")).toBeEnabled();
    expect(screen.getByRole("link", { name: "Abrir o Pluggy" })).toBeVisible();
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
      "O banco pediu nova confirmação.",
    );
  });
  it("changes the identifier of the bank, not the bank", async () => {
    const calls = serve({
      view: view({ connections: [confirmed()] }),
      item: { outcome: "linked", id: "consent-synthetic" },
      preview: preview(),
      confirm: result,
    });
    renderUi(<ConnectionsPageClient selectedId="consent-synthetic" />);
    const user = userEvent.setup();
    await screen.findByText("O ID deste banco termina em 9b41.");
    await user.click(await button("Trocar ID"));
    await screen.findByRole("heading", { name: "Novo ID do banco" });
    await user.type(await field("ID do banco no Pluggy"), itemId);
    await user.click(await button("Trazer dados"));
    await screen.findByRole("heading", { name: "Banco adicionado" });
    expect(sent(calls, "item")).toEqual({ itemId });
    expect(
      screen.queryByRole("button", { name: "Adicionar outro" }),
    ).toBeNull();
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
    expect(dialog).toHaveTextContent("O que já veio continua aqui");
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
