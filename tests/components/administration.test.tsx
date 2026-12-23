import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "@/components/ui/form-dialog";
import type { ServiceCheck } from "@/modules/administration/application/platform";
import {
  AccessForm,
  EditAccountForm,
} from "@/modules/administration/components/access-form";
import {
  BlockButton,
  DeleteAccountButton,
  RevokeSessionsButton,
} from "@/modules/administration/components/account-actions";
import {
  AccountBadges,
  initialsOf,
} from "@/modules/administration/components/account-identity";
import { AccountSearch } from "@/modules/administration/components/account-search";
import { AuditFilters } from "@/modules/administration/components/audit-filters";
import { auditHref } from "@/modules/administration/components/audit-href";
import { AuditTimeline } from "@/modules/administration/components/audit-timeline";
import { ActivityChart } from "@/modules/administration/components/activity-chart";
import { ServiceCard } from "@/modules/administration/components/service-card";
import type { AuditEvent } from "@/modules/administration/domain/audit";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

const person = "00000000-0000-4000-8000-000000000001";
const owner = "00000000-0000-4000-8000-000000000002";
const removed = "abcdef12-0000-4000-8000-000000000003";
const password = "Synthetic password 2026!";
const email = "pessoa@synthetic.invalid";

beforeEach(() => navigation.reset());

describe("AccessForm", () => {
  async function fillCreation() {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nome"), "Pessoa sintética");
    await user.type(screen.getByLabelText("E-mail"), email);
    await user.type(
      screen.getByLabelText("Senha inicial", { selector: "input" }),
      password,
    );
    await user.click(
      screen.getByRole("button", { name: "Criar conta de acesso" }),
    );
  }
  it("creates the account and refreshes the list", async () => {
    const spy = stubFetch(jsonResponse({ ok: true }, 201));
    renderUi(<AccessForm />);
    await fillCreation();
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/admin/users");
    expect(spy.mock.calls[0]![1]!.method).toBe("POST");
    expect(sentBody(spy)).toEqual({
      name: "Pessoa sintética",
      email,
      password,
    });
  });
  it("names a repeated e-mail and moves focus to the message", async () => {
    stubFetch(jsonResponse({ error: "conflict" }, 409));
    renderUi(<AccessForm />);
    await fillCreation();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Já existe uma conta com esse e-mail.");
    await waitFor(() => expect(alert.parentElement).toHaveFocus());
    expect(navigation.router.refresh).not.toHaveBeenCalled();
  });
  it("locks the fields while saving and sends only one request", async () => {
    let release!: (response: Response) => void;
    const spy = stubFetch(new Response());
    spy.mockImplementation(
      () => new Promise<Response>((done) => (release = done)),
    );
    renderUi(<AccessForm />);
    await fillCreation();
    expect(await screen.findByRole("group")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Salvando…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(spy).toHaveBeenCalledTimes(1);
    release(jsonResponse({ ok: true }, 201));
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
  });
  it("sets a temporary password without asking for name or e-mail", async () => {
    const spy = stubFetch(jsonResponse({ ok: true }));
    renderUi(<AccessForm userId={person} />);
    expect(screen.queryByLabelText("Nome")).toBeNull();
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText("Senha temporária", { selector: "input" }),
      password,
    );
    await user.click(
      screen.getByRole("button", { name: "Definir senha temporária" }),
    );
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe(`/api/admin/users/${person}`);
    expect(sentBody(spy)).toEqual({ action: "resetPassword", password });
  });
  it("closes its dialog with a confirmation once saved", async () => {
    stubFetch(jsonResponse({ ok: true }));
    renderUi(
      <FormDialog title="Senha" triggerLabel="Abrir">
        <AccessForm userId={person} />
      </FormDialog>,
      { toaster: true },
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    await user.type(
      dialog.getByLabelText("Senha temporária", { selector: "input" }),
      password,
    );
    await user.click(
      dialog.getByRole("button", { name: "Definir senha temporária" }),
    );
    expect(
      await screen.findByText("Salvo. Entregue a senha pessoalmente."),
    ).toBeInTheDocument();
  });
  it("is equally available in English", () => {
    renderUi(<AccessForm />, { locale: "en" });
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create access account" }),
    ).toBeInTheDocument();
  });
});

describe("EditAccountForm", () => {
  const setup = () =>
    renderUi(
      <EditAccountForm userId={person} name="Pessoa antiga" email={email} />,
    );
  async function rename() {
    const user = userEvent.setup();
    const name = screen.getByLabelText("Nome");
    await user.clear(name);
    await user.type(name, "Pessoa nova");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
  }
  it("starts from the current values and sends the edit", async () => {
    const spy = stubFetch(jsonResponse({ ok: true }));
    setup();
    expect(screen.getByLabelText("E-mail")).toHaveValue(email);
    await rename();
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(spy.mock.calls[0]![1]!.method).toBe("PATCH");
    expect(sentBody(spy)).toEqual({
      action: "edit",
      name: "Pessoa nova",
      email,
    });
  });
  it.each([
    [409, "conflict", "Já existe uma conta com esse e-mail."],
    [400, "invalid", "Confira o nome e o e-mail informados."],
    [404, "notFound", "Esta conta não existe mais."],
  ])("explains a %i answer", async (status, error, message) => {
    stubFetch(jsonResponse({ error }, status));
    setup();
    await rename();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });
});

describe("account actions", () => {
  it("cannot end sessions when there are none", () => {
    renderUi(<RevokeSessionsButton userId={person} activeSessions={0} />);
    expect(
      screen.getByRole("button", { name: "Encerrar sessões" }),
    ).toBeDisabled();
  });
  it("says how many sessions end before ending them", async () => {
    const spy = stubFetch(jsonResponse({ ok: true }));
    renderUi(<RevokeSessionsButton userId={person} activeSessions={2} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Encerrar sessões" }));
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    expect(
      dialog.getByText(/As 2 sessões ativas serão encerradas/u),
    ).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Encerrar sessões" }));
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({ action: "revokeSessions" });
  });
  it.each([
    [false, "Bloquear", "block", /perde o acesso agora/u],
    [true, "Reativar", "reactivate", /volta a poder entrar/u],
  ])(
    "states the consequence when blocked is %s",
    async (blocked, label, action, consequence) => {
      const spy = stubFetch(jsonResponse({ ok: true }));
      renderUi(<BlockButton userId={person} blocked={blocked} />);
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: label }));
      const dialog = within(document.querySelector("dialog") as HTMLElement);
      expect(dialog.getByText(consequence)).toBeInTheDocument();
      await user.click(dialog.getByRole("button", { name: label }));
      await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
      expect(sentBody(spy)).toEqual({ action });
    },
  );
  it("does not focus an action when the blocking dialog opens by pointer", async () => {
    renderUi(<BlockButton userId={person} blocked={false} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Bloquear" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    const cancel = within(dialog).getByRole("button", { name: "Cancelar" });

    expect(dialog).toHaveFocus();
    expect(cancel).not.toHaveFocus();
  });
  it("keeps the safe action as initial focus when opened from the keyboard", async () => {
    renderUi(<BlockButton userId={person} blocked={false} />);
    const trigger = screen.getByRole("button", { name: "Bloquear" });
    trigger.focus();
    await userEvent.setup().keyboard("{Enter}");

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(
      within(dialog).getByRole("button", { name: "Cancelar" }),
    ).toHaveFocus();
  });
  it("keeps the dialog open with the reason when the change fails", async () => {
    stubFetch(jsonResponse({ error: "notFound" }, 404));
    renderUi(<BlockButton userId={person} blocked={false} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Bloquear" }));
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    await user.click(dialog.getByRole("button", { name: "Bloquear" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Esta conta não existe mais.",
    );
    expect(navigation.router.refresh).not.toHaveBeenCalled();
  });
});

describe("DeleteAccountButton", () => {
  async function open() {
    renderUi(<DeleteAccountButton userId={person} email={email} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Excluir conta" }));
    return {
      user,
      dialog: within(document.querySelector("dialog") as HTMLElement),
    };
  }
  const confirmation = `Digite o e-mail da conta: ${email}`;
  const adminPassword = "Sua senha de administrador";
  const confirm = "Excluir definitivamente";
  async function fill(
    user: ReturnType<typeof userEvent.setup>,
    dialog: ReturnType<typeof within>,
  ) {
    await user.type(dialog.getByLabelText(confirmation), email);
    await user.type(
      dialog.getByLabelText(adminPassword, { selector: "input" }),
      password,
    );
    await user.click(dialog.getByRole("button", { name: confirm }));
  }
  it("names everything that is lost, with the first field focused", async () => {
    const { dialog } = await open();
    expect(dialog.getByText(/todo o espaço financeiro/u)).toBeInTheDocument();
    expect(dialog.getByText(/os anexos guardados/u)).toBeInTheDocument();
    expect(dialog.getByText(/A auditoria permanece/u).closest("ul")).toBeNull();
    expect(dialog.getByLabelText(confirmation)).toHaveFocus();
  });
  it("does nothing until both confirmations are filled", async () => {
    const spy = stubFetch(jsonResponse({}));
    const { dialog, user } = await open();
    const button = dialog.getByRole("button", { name: confirm });
    expect(button).toHaveAttribute("aria-disabled", "true");
    await user.click(button);
    await user.type(dialog.getByLabelText(confirmation), email);
    await user.click(button);
    expect(spy).not.toHaveBeenCalled();
  });
  it("sends both and returns to the list", async () => {
    const spy = stubFetch(jsonResponse({ objectCleanupPending: false }));
    const { dialog, user } = await open();
    await fill(user, dialog);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/admin/users?notice=deleted",
      ),
    );
    expect(spy.mock.calls[0]![0]).toBe(`/api/admin/users/${person}`);
    expect(spy.mock.calls[0]![1]!.method).toBe("DELETE");
    expect(sentBody(spy)).toEqual({ confirmation: email, password });
  });
  it("carries the pending cleanup to the list", async () => {
    stubFetch(jsonResponse({ objectCleanupPending: true }));
    const { dialog, user } = await open();
    await fill(user, dialog);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/admin/users?notice=deletedCleanup",
      ),
    );
  });
  it.each([
    [400, "invalid", "O e-mail digitado não é o desta conta."],
    [403, "forbidden", "Senha de administrador incorreta."],
    [
      429,
      "capacity",
      "Muitas tentativas com senha incorreta. Aguarde 15 minutos e tente novamente.",
    ],
    [404, "notFound", "Esta conta não existe mais."],
    [
      503,
      "unavailable",
      "Não foi possível concluir. Confira sua sessão e tente novamente.",
    ],
  ])("stays open and explains a %i answer", async (status, error, message) => {
    stubFetch(jsonResponse({ error }, status));
    const { dialog, user } = await open();
    await fill(user, dialog);
    expect(await dialog.findByRole("alert")).toHaveTextContent(message);
    expect(navigation.router.push).not.toHaveBeenCalled();
  });
  it("forgets what was typed when closed", async () => {
    const { dialog, user } = await open();
    await user.type(dialog.getByLabelText(confirmation), email);
    await user.click(dialog.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Excluir conta" }));
    expect(
      within(document.querySelector("dialog") as HTMLElement).getByLabelText(
        confirmation,
      ),
    ).toHaveValue("");
  });
});

describe("account identity", () => {
  it.each([
    ["Pessoa Sintética Silva", "PS"],
    ["pessoa", "P"],
    ["  Élida   Óliver ", "ÉÓ"],
  ])("abbreviates %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
  it("shows a state only when it asks for attention", () => {
    const { container } = renderUi(
      <AccountBadges blocked={false} mustChangePassword={false} />,
    );
    expect(container).toHaveTextContent("");
  });
  it("carries each state as text, not only color", () => {
    renderUi(<AccountBadges blocked mustChangePassword />);
    expect(screen.getByText("Bloqueada")).toBeInTheDocument();
    expect(screen.getByText("Troca pendente")).toBeInTheDocument();
  });
});

describe("AccountSearch", () => {
  it("filters shortly after typing, keeping the state filter", async () => {
    renderUi(<AccountSearch query="" status="blocked" />);
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("searchbox", { name: "Buscar por nome ou e-mail" }),
      "ana",
    );
    await waitFor(() =>
      expect(navigation.router.replace).toHaveBeenLastCalledWith(
        "/admin/users?q=ana&status=blocked",
        { scroll: false },
      ),
    );
    expect(navigation.router.replace).toHaveBeenCalledTimes(1);
  });
  it("clears back to the plain address", async () => {
    renderUi(<AccountSearch query="ana" status="all" />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Limpar busca" }));
    await waitFor(() =>
      expect(navigation.router.replace).toHaveBeenCalledWith("/admin/users", {
        scroll: false,
      }),
    );
  });
});

const event = (changes: Partial<AuditEvent>): AuditEvent => ({
  id: `${Math.random()}`,
  actorId: owner,
  targetId: person,
  action: "participant.blocked",
  occurredAt: "2026-11-04T15:00:00.000Z",
  actorName: "Dona da plataforma",
  targetName: "Pessoa sintética",
  ...changes,
});
describe("AuditTimeline", () => {
  const timeline = (events: AuditEvent[], grouped = false) =>
    renderUi(
      <AuditTimeline
        events={events}
        administratorId={owner}
        grouped={grouped}
      />,
    );
  it("reads as a sentence, linking only the managed account", () => {
    timeline([event({})]);
    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent(
      "Dona da plataforma bloqueou Pessoa sintética",
    );
    expect(within(row).getByRole("link")).toHaveAccessibleName(
      "Pessoa sintética",
    );
    expect(within(row).getByRole("link")).toHaveAttribute(
      "href",
      `/admin/users/${person}`,
    );
  });
  it("does not repeat the person in what they did themselves", () => {
    timeline([
      event({
        action: "session.started",
        actorId: person,
        actorName: "Pessoa sintética",
      }),
    ]);
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "Pessoa sintética entrou",
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
  it("shows a deleted account by its identifier, with no link and no name", () => {
    timeline([
      event({
        action: "participant.deleted",
        targetId: removed,
        targetName: null,
      }),
    ]);
    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("Conta excluída");
    expect(row).toHaveTextContent("#abcdef12");
    expect(row).toHaveTextContent(removed);
    expect(within(row).queryByRole("link")).toBeNull();
  });
  it("explains an account created by the operational tool", () => {
    timeline([
      event({
        action: "participant.created",
        actorId: person,
        actorName: "Pessoa sintética",
      }),
    ]);
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "A conta de Pessoa sintética foi criada pela operação",
    );
  });
  it("groups by day in the configured time zone", () => {
    timeline(
      [
        event({ occurredAt: "2026-11-04T15:00:00.000Z" }),
        // 01:00 UTC on the 4th is still the 3rd in Brazil.
        event({ occurredAt: "2026-11-04T01:00:00.000Z" }),
      ],
      true,
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((v) => v.textContent),
    ).toEqual([
      "quarta-feira, 4 de novembro de 2026",
      "terça-feira, 3 de novembro de 2026",
    ]);
  });
  it("has the sentences in English too", () => {
    renderUi(<AuditTimeline events={[event({})]} administratorId={owner} />, {
      locale: "en",
    });
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "Dona da plataforma blocked Pessoa sintética",
    );
  });
});

describe("audit filters", () => {
  it("builds addresses with only what is set", () => {
    expect(auditHref({})).toBe("/admin/audit");
    expect(
      auditHref({ category: "access", action: "", to: "2026-11-04" }),
    ).toBe("/admin/audit?category=access&to=2026-11-04");
    expect(auditHref({ account: person }, "/api/admin/audit/export")).toBe(
      `/api/admin/audit/export?account=${person}`,
    );
    expect(
      auditHref({ from: "2026-01-01" }, undefined, { cursor: "next" }),
    ).toBe("/admin/audit?from=2026-01-01&cursor=next");
  });
  const accounts = [{ value: person, label: "Pessoa sintética" }];
  it("shows what is selected and offers to clear only then", () => {
    const { unmount } = renderUi(
      <AuditFilters values={{}} accounts={accounts} />,
    );
    expect(screen.queryByRole("link", { name: "Limpar filtros" })).toBeNull();
    unmount();
    renderUi(
      <AuditFilters
        values={{ account: person, action: "session.started" }}
        accounts={accounts}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Conta" })).toHaveTextContent(
      "Pessoa sintética",
    );
    expect(screen.getByRole("combobox", { name: "Ação" })).toHaveTextContent(
      "Login concluído",
    );
    expect(
      screen.getByRole("link", { name: "Limpar filtros" }),
    ).toHaveAttribute("href", "/admin/audit");
  });
  it("folds the fields behind a toggle until a filter is in use", async () => {
    const { unmount } = renderUi(
      <AuditFilters values={{}} accounts={accounts} />,
    );
    const toggle = screen.getByRole("button", { name: "Filtros" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const fields = document.getElementById(
      toggle.getAttribute("aria-controls")!,
    );
    expect(fields).toHaveClass("hidden");
    await userEvent.setup().click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(fields).not.toHaveClass("hidden");
    unmount();
    renderUi(
      <AuditFilters
        values={{ account: person, from: "2026-11-01" }}
        accounts={accounts}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Filtros 2 aplicados" }),
    ).toHaveAttribute("aria-expanded", "true");
  });
  it("applies a date as soon as it is complete, keeping the other filters", async () => {
    renderUi(<AuditFilters values={{ account: person }} accounts={accounts} />);
    await userEvent
      .setup()
      .type(screen.getByRole("textbox", { name: "De" }), "01112026");
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        `/admin/audit?account=${person}&from=2026-11-01`,
      ),
    );
  });
});

describe("ActivityChart", () => {
  const activity = [
    { day: "2026-11-03", accounts: 2, security: 1, access: 0 },
    { day: "2026-11-04", accounts: 1, security: 0, access: 4 },
  ];
  it("gives identity and totals as text, and every value in a table", () => {
    renderUi(<ActivityChart activity={activity} />);
    expect(
      screen.getByRole("img", { name: /8 eventos em 2 dias/u }),
    ).toBeInTheDocument();
    const legend = screen.getAllByRole("listitem");
    expect(legend[0]).toHaveTextContent("Contas3");
    expect(legend[1]).toHaveTextContent("Segurança1");
    expect(legend[2]).toHaveTextContent("Acessos4");
    const table = within(screen.getByRole("table", { hidden: true }));
    expect(
      table.getAllByRole("row", { hidden: true }).at(-1),
    ).toHaveTextContent(/04\/11\s*104/u);
  });
  it("describes a period with no events", () => {
    renderUi(
      <ActivityChart
        activity={[{ day: "2026-11-04", accounts: 0, security: 0, access: 0 }]}
      />,
    );
    expect(
      screen.getByRole("img", { name: /Nenhum evento em 1 dias/u }),
    ).toBeInTheDocument();
  });
});

describe("ServiceCard", () => {
  const service = (changes: Partial<ServiceCheck>): ServiceCheck => ({
    id: "open-finance",
    group: "external",
    state: "notImplemented",
    provider: "Polp / Celcoin v2",
    latencyMs: null,
    failure: null,
    configuration: [
      { name: "POLP_SANDBOX_CLIENT_ID", present: true },
      { name: "POLP_SANDBOX_CLIENT_SECRET", present: false },
    ],
    ...changes,
  });
  it("names variables and their presence, with nothing that could be a value", () => {
    const { container } = renderUi(<ServiceCard service={service({})} />);
    const list = within(
      screen.getByRole("list", { name: "Configuração de Open Finance" }),
    );
    expect(list.getAllByRole("listitem")[0]).toHaveTextContent(
      "POLP_SANDBOX_CLIENT_IDdefinida",
    );
    expect(list.getAllByRole("listitem")[1]).toHaveTextContent(
      "POLP_SANDBOX_CLIENT_SECRETausente",
    );
    expect(container.textContent).not.toMatch(/https?:|postgres|password/iu);
  });
  it("does not present a connector without adapter as a failure", () => {
    renderUi(<ServiceCard service={service({})} />);
    expect(screen.getByText("Não implementado")).toBeInTheDocument();
    expect(screen.queryByRole("note")).toBeNull();
    expect(screen.queryByText("Indisponível")).toBeNull();
  });
  it("shows latency only when it was measured", () => {
    renderUi(
      <ServiceCard
        service={service({
          id: "database",
          state: "operational",
          provider: "PostgreSQL 18.6",
          latencyMs: 12,
          configuration: [],
        })}
      />,
    );
    expect(screen.getByText("Operacional")).toBeInTheDocument();
    expect(screen.getByText("12 ms")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
  it.each([
    ["timeout", "Não respondeu a tempo."],
    ["unreachable", "Não foi possível alcançar o serviço."],
    ["denied", "O serviço recusou as credenciais."],
    ["failed", "A verificação falhou."],
  ] as const)("translates the failure %s", (failure, message) => {
    renderUi(
      <ServiceCard service={service({ state: "unavailable", failure })} />,
    );
    expect(screen.getByText("Indisponível")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(message);
  });
});
