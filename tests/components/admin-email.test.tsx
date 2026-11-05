import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EmailActivityPanel } from "@/modules/administration/components/email-controls";
import {
  EmailActivityStats,
  EmailHistory,
  EmailProviderPanel,
  EmailStateBadge,
} from "@/modules/administration/components/email-panel";
import type {
  EmailHistoryItem,
  EmailPanel,
} from "@/modules/email/application/panel";
import type { EmailErrorCode } from "@/modules/email/domain/policy";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import {
  Providers,
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

beforeEach(() => navigation.reset());

const provider = (
  extra: Partial<EmailPanel["provider"]> = {},
): EmailPanel["provider"] => ({
  state: "operational",
  name: "Brevo",
  failure: null,
  checkedAt: "2026-11-05T12:00:00.000Z",
  senderAddress: "remetente@synthetic.invalid",
  senderVerified: true,
  domainVerified: false,
  configuration: [
    { name: "EMAIL_PROVIDER", present: true },
    { name: "BREVO_API_KEY", present: false },
  ],
  ...extra,
});
const item = (extra: Partial<EmailHistoryItem> = {}): EmailHistoryItem => ({
  id: "00000000-0000-4000-8000-000000000001",
  kind: "diagnostic",
  state: "accepted",
  attempts: 1,
  error: null,
  requestedAt: "2026-11-05T12:00:00.000Z",
  updatedAt: "2026-11-05T12:00:05.000Z",
  ...extra,
});
describe("EmailProviderPanel", () => {
  it("names the provider, its state, last check and sender", () => {
    renderUi(<EmailProviderPanel provider={provider()} />);
    expect(screen.getByRole("heading", { name: "Brevo" })).toBeVisible();
    expect(screen.getByText("Operacional")).toBeVisible();
    expect(screen.getByText(/^Verificado em /u)).toBeVisible();
    expect(screen.getByText("remetente@synthetic.invalid")).toBeVisible();
  });
  it.each([
    [true, "Verificado"],
    [false, "Não verificado"],
    [null, "Desconhecido"],
  ] as const)("reads a verification of %s as %s", (value, label) => {
    renderUi(
      <EmailProviderPanel
        provider={provider({ senderVerified: value, domainVerified: value })}
      />,
    );
    for (const name of ["Remetente", "Domínio"]) {
      const row = screen.getByText(name).closest("dt")!.parentElement!;
      expect(within(row).getByText(label)).toBeVisible();
    }
  });
  it("gives unknown the neutral look, neither approval nor failure", () => {
    renderUi(
      <EmailProviderPanel
        provider={provider({ senderVerified: null, domainVerified: false })}
      />,
    );
    const unknown = screen.getByText("Desconhecido");
    expect(unknown.className).toContain("bg-subtle");
    expect(unknown.className).not.toMatch(/success|danger|warning/u);
    expect(screen.getByText("Não verificado").className).toContain("warning");
  });
  it("shows the failure from the closed catalog", () => {
    renderUi(
      <EmailProviderPanel
        provider={provider({ state: "unavailable", failure: "unreachable" })}
      />,
    );
    expect(screen.getByText("Indisponível")).toBeVisible();
    expect(screen.getByRole("note")).toHaveTextContent(
      "Não foi possível alcançar o serviço.",
    );
  });
  it("reports a provider never checked and no sender without alarm", () => {
    renderUi(
      <EmailProviderPanel
        provider={provider({
          state: "notConfigured",
          checkedAt: null,
          senderAddress: null,
          senderVerified: null,
          domainVerified: null,
        })}
      />,
    );
    expect(screen.getByText("Não configurado")).toBeVisible();
    expect(screen.getByText("Nenhuma verificação registrada")).toBeVisible();
    expect(screen.getByText("Não informado")).toBeVisible();
    expect(screen.queryByRole("note")).toBeNull();
  });
  it("lists variable names with presence, never a value", () => {
    renderUi(<EmailProviderPanel provider={provider()} />);
    const list = screen.getByRole("list", {
      name: "Configuração de E-mail transacional",
    });
    const [first, second] = within(list).getAllByRole("listitem");
    expect(first).toHaveTextContent("EMAIL_PROVIDERdefinida");
    expect(second).toHaveTextContent("BREVO_API_KEYausente");
  });
  it("speaks English with the same structure", () => {
    renderUi(<EmailProviderPanel provider={provider()} />, { locale: "en" });
    expect(screen.getByText("Verified")).toBeVisible();
    expect(screen.getByText("Not verified")).toBeVisible();
    expect(screen.getByText("Sending address")).toBeVisible();
  });
});

describe("EmailActivityStats", () => {
  const totals = {
    requested: 1200,
    accepted: 900,
    failed: 3,
    pending: 7,
    retries: 11,
  };
  const value = (label: string) =>
    screen.getByText(label).closest("dt")!.nextElementSibling!;
  it("shows each total under its own label", () => {
    renderUi(<EmailActivityStats totals={totals} lastAcceptedAt={null} />);
    expect(value("Solicitadas")).toHaveTextContent("1.200");
    expect(value("Aceitas")).toHaveTextContent("900");
    expect(value("Com falha")).toHaveTextContent("3");
    expect(value("Pendentes")).toHaveTextContent("7");
    expect(value("Novas tentativas")).toHaveTextContent("11");
  });
  it("says nothing was accepted yet, plainly and without alarm", () => {
    renderUi(<EmailActivityStats totals={totals} lastAcceptedAt={null} />);
    const none = screen.getByText("Nenhum ainda");
    expect(none.className).toContain("text-muted-foreground");
    expect(none.className).not.toMatch(/danger|warning/u);
  });
  it("shows the last acceptance when there is one", () => {
    renderUi(
      <EmailActivityStats
        totals={totals}
        lastAcceptedAt="2026-11-05T12:00:00.000Z"
      />,
    );
    expect(screen.queryByText("Nenhum ainda")).toBeNull();
    expect(value("Último aceite")).toHaveTextContent("05/11/2026");
  });
});

describe("EmailHistory", () => {
  it("offers an empty state, not an empty table", () => {
    renderUi(<EmailHistory items={[]} total={0} />);
    expect(
      screen.getByRole("heading", { name: "Nenhuma mensagem no histórico" }),
    ).toBeVisible();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("shows a row's time, type, state, attempts and error", () => {
    renderUi(
      <EmailHistory
        items={[item({ state: "failed", attempts: 5, error: "rate-limited" })]}
        total={1}
      />,
    );
    const [, row] = screen.getAllByRole("row");
    expect(
      within(row!).getByRole("rowheader", { name: /05\/11\/2026/u }),
    ).toBeVisible();
    expect(within(row!).getByText("Diagnóstico")).toBeVisible();
    expect(within(row!).getByText("Com falha")).toBeVisible();
    expect(within(row!).getByText("5 tentativas")).toBeInTheDocument();
    expect(
      within(row!).getByText("O provedor limitou os envios."),
    ).toBeVisible();
  });
  it("has no column that could hold a recipient, subject, body or link", () => {
    renderUi(<EmailHistory items={[item()]} total={1} />);
    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["Solicitada em", "Tipo", "Estado", "Tentativas", "Erro"]);
    const table = screen.getByRole("table");
    expect(table.textContent).not.toContain("@");
    expect(within(table).queryByRole("link")).toBeNull();
  });
  it("names the scrollable table apart from the section around it", () => {
    renderUi(<EmailHistory items={[item()]} total={1} />);
    expect(
      screen.getByRole("region", { name: "Mensagens do histórico" }),
    ).toBeVisible();
    expect(screen.getByRole("region", { name: "Histórico" })).toBeVisible();
  });
  it("marks the absence of an error for screen readers", () => {
    renderUi(<EmailHistory items={[item()]} total={1} />);
    expect(screen.getByText("Sem erro")).toBeInTheDocument();
  });
  it("does not trust an unknown kind to be in the catalog", () => {
    renderUi(
      <EmailHistory
        items={[item({ kind: "constructor" }), item({ id: "b", kind: "new" })]}
        total={2}
      />,
    );
    expect(screen.getAllByText("Outro tipo")).toHaveLength(2);
  });
  it("says how much of the history is listed only when it is partial", () => {
    const { rerender } = renderUi(<EmailHistory items={[item()]} total={1} />);
    expect(screen.queryByText("1 de 30")).toBeNull();
    rerender(
      <Providers>
        <EmailHistory items={[item()]} total={30} />
      </Providers>,
    );
    expect(screen.getByText("1 de 30")).toBeVisible();
  });
  it.each(Object.keys(pt.Administration.emailPanel.emailErrors))(
    "has a sanitized message for %s in both languages",
    (code) => {
      const key = code as EmailErrorCode;
      expect(en.Administration.emailPanel.emailErrors[key]).toBeTruthy();
      renderUi(<EmailHistory items={[item({ error: key })]} total={1} />);
      expect(
        screen.getByText(pt.Administration.emailPanel.emailErrors[key]),
      ).toBeVisible();
    },
  );
});

describe("EmailStateBadge", () => {
  it.each([
    ["queued", "Na fila", "Queued"],
    ["sending", "Enviando", "Sending"],
    ["retrying", "Tentando de novo", "Retrying"],
    ["accepted", "Aceita", "Accepted"],
    ["failed", "Com falha", "Failed"],
  ] as const)("labels %s in both languages", (state, portuguese, english) => {
    const first = renderUi(<EmailStateBadge state={state} />);
    expect(screen.getByText(portuguese)).toBeVisible();
    first.unmount();
    renderUi(<EmailStateBadge state={state} />, { locale: "en" });
    expect(screen.getByText(english)).toBeVisible();
  });
});

describe("EmailActivityPanel", () => {
  const panel = (paused = false, repeatableFailures = 0) => (
    <EmailActivityPanel paused={paused} repeatableFailures={repeatableFailures}>
      <p>Totais sintéticos</p>
    </EmailActivityPanel>
  );
  it("states the retained period in its title and shows the data", () => {
    renderUi(panel());
    expect(
      screen.getByRole("heading", { name: "Envios nos últimos 30 dias" }),
    ).toBeVisible();
    expect(screen.getByText("Totais sintéticos")).toBeVisible();
  });
  it("explains in a popover the retained period and that accepted is not delivered", async () => {
    renderUi(panel());
    await userEvent
      .setup()
      .click(
        screen.getByRole("button", { name: /Envios nos últimos 30 dias/u }),
      );
    const help = screen.getByRole("dialog", { hidden: true });
    expect(help).toHaveTextContent("histórico retido, de 30 dias");
    expect(help).toHaveTextContent("não que ela chegou à caixa de entrada");
  });
  it("pauses, showing the current state, and refreshes", async () => {
    const spy = stubFetch(jsonResponse({ changed: 1 }));
    renderUi(panel());
    expect(screen.getByText("Fila ativa")).toBeVisible();
    const button = screen.getByRole("button", { name: "Pausar envios" });
    const user = userEvent.setup();
    await user.click(button);
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/admin/email");
    expect(spy.mock.calls[0]![1]!.method).toBe("POST");
    expect(sentBody(spy)).toEqual({ action: "pause" });
    expect(button).toHaveFocus();
    expect(await screen.findByText("Envios pausados.")).toBeInTheDocument();
  });
  it("resumes when paused", async () => {
    const spy = stubFetch(jsonResponse({ changed: 1 }));
    renderUi(panel(true));
    expect(screen.getByText("Fila pausada")).toBeVisible();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Retomar envios" }));
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({ action: "resume" });
    expect(await screen.findByText("Envios retomados.")).toBeInTheDocument();
  });
  it("marks pending and sends only one request, keeping the focus", async () => {
    let release!: (response: Response) => void;
    const spy = stubFetch(new Response());
    spy.mockImplementation(
      () => new Promise<Response>((done) => (release = done)),
    );
    renderUi(panel());
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "Pausar envios" });
    await user.click(button);
    const busy = await screen.findByRole("button", { name: "Pausando…" });
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).toHaveFocus();
    await user.click(busy);
    expect(spy).toHaveBeenCalledTimes(1);
    release(jsonResponse({ changed: 1 }));
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
  });
  it("shows a failure, keeps the state and does not refresh", async () => {
    stubFetch(jsonResponse({ error: "failure" }, 500));
    renderUi(panel());
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "Pausar envios" });
    await user.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível concluir. Confira sua sessão e tente novamente.",
    );
    expect(navigation.router.refresh).not.toHaveBeenCalled();
    expect(screen.getByText("Fila ativa")).toBeVisible();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "false");
  });
  it("shows a network failure as the same message", async () => {
    stubFetch(new Error("offline"));
    renderUi(panel(true));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Retomar envios" }));
    expect(await screen.findByRole("alert")).toBeVisible();
  });
  it("hides the repeat action when no failure can be repeated", () => {
    renderUi(panel(false, 0));
    expect(screen.queryByRole("button", { name: "Repetir falhas" })).toBeNull();
    expect(screen.queryByText(/podem? ser repetida/u)).toBeNull();
  });
  it("shows the count of repeatable failures", () => {
    const { unmount } = renderUi(panel(false, 1));
    expect(screen.getByText("1 falha pode ser repetida")).toBeVisible();
    unmount();
    renderUi(panel(false, 3));
    expect(screen.getByText("3 falhas podem ser repetidas")).toBeVisible();
  });
  it("repeats only after confirming, stating the consequence", async () => {
    const spy = stubFetch(jsonResponse({ changed: 2 }));
    renderUi(panel(false, 2));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Repetir falhas" }));
    expect(spy).not.toHaveBeenCalled();
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    expect(
      dialog.getByRole("heading", { name: "Repetir 2 falhas?" }),
    ).toBeVisible();
    expect(
      dialog.getByText(/falhas que o provedor certamente recusou/u),
    ).toBeVisible();
    expect(dialog.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    await user.click(dialog.getByRole("button", { name: "Repetir falhas" }));
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({ action: "retryFailed" });
    expect(
      await screen.findByText("2 falhas voltaram para a fila."),
    ).toBeVisible();
  });
  it("sends nothing when the confirmation is cancelled", async () => {
    const spy = stubFetch(jsonResponse({ changed: 2 }));
    renderUi(panel(false, 2));
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Repetir falhas" });
    await user.click(trigger);
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    await user.click(dialog.getByRole("button", { name: "Cancelar" }));
    expect(spy).not.toHaveBeenCalled();
    expect(navigation.router.refresh).not.toHaveBeenCalled();
  });
  it("keeps the dialog open with the failure when repeating fails", async () => {
    stubFetch(jsonResponse({ error: "failure" }, 500));
    renderUi(panel(false, 2));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Repetir falhas" }));
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    await user.click(dialog.getByRole("button", { name: "Repetir falhas" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Não foi possível concluir. Confira sua sessão e tente novamente.",
    );
    expect(navigation.router.refresh).not.toHaveBeenCalled();
  });
  it("warns in the confirmation that a paused queue will hold the repeats", async () => {
    stubFetch(jsonResponse({ changed: 1 }));
    renderUi(panel(true, 1));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Repetir falhas" }));
    const dialog = within(document.querySelector("dialog") as HTMLElement);
    expect(
      dialog.getByText(/só serão enviadas depois de retomá-la/u),
    ).toBeVisible();
  });
  it("moves the focus to the panel when the last failure leaves with the button", () => {
    const { rerender } = renderUi(panel(false, 1));
    const trigger = screen.getByRole("button", { name: "Repetir falhas" });
    trigger.focus();
    rerender(<Providers>{panel(false, 0)}</Providers>);
    expect(screen.getByRole("button", { name: "Pausar envios" })).toHaveFocus();
  });
  it("does not take the focus when the page simply opens without failures", () => {
    renderUi(panel(false, 0));
    expect(document.body).toHaveFocus();
  });
});
