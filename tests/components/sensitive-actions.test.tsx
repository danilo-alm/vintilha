import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChangePasswordForm } from "@/modules/access/components/change-password-form";
import {
  CreateToken,
  RevokeToken,
} from "@/modules/settings/components/api-tokens";
import { Delta } from "@/modules/overview/components/delta";
import { EntryDelete } from "@/modules/transactions/components/entry-delete";
import { FormDialogContext } from "@/components/ui/form-dialog-context";
import pt from "@/messages/pt-BR.json";
import {
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

const hidden = { hidden: true };

describe("ChangePasswordForm", () => {
  const assign = vi.fn();
  beforeEach(() => {
    assign.mockReset();
    vi.stubGlobal("location", {
      origin: "http://vintilha.test",
      assign,
      protocol: "http:",
    });
  });
  const password = (label: string) =>
    screen.getByLabelText(label, { selector: "input" });
  async function fill(chosen = "senha-sintetica-nova", confirmation = chosen) {
    const user = userEvent.setup();
    await user.type(password(pt.PasswordChange.currentPassword), "temporaria");
    await user.type(password(pt.PasswordChange.newPassword), chosen);
    await user.type(password(pt.PasswordChange.confirmation), confirmation);
    await user.click(
      screen.getByRole("button", { name: pt.PasswordChange.submit }),
    );
  }
  it("does not send when the confirmation differs", async () => {
    const spy = stubFetch(jsonResponse({}));
    renderUi(<ChangePasswordForm />);
    await fill("senha-sintetica-nova", "outra-senha-sintetica");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      pt.PasswordChange.mismatch,
    );
    expect(spy).not.toHaveBeenCalled();
  });
  it("sends only the two passwords and returns to login", async () => {
    const spy = stubFetch(jsonResponse({ ok: true }));
    renderUi(<ChangePasswordForm />);
    await fill();
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        "http://vintilha.test/login?passwordChanged=1",
      ),
    );
    expect(sentBody(spy)).toEqual({
      currentPassword: "temporaria",
      newPassword: "senha-sintetica-nova",
    });
  });
  it.each([
    [400, pt.PasswordChange.invalid],
    [401, pt.PasswordChange.failure],
    [503, pt.PasswordChange.failure],
  ])("explains HTTP %i and stays on the page", async (status, message) => {
    stubFetch(jsonResponse({}, status));
    renderUi(<ChangePasswordForm />);
    await fill();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(assign).not.toHaveBeenCalled();
  });
  it("survives a network failure", async () => {
    stubFetch(new Error("offline"));
    renderUi(<ChangePasswordForm />);
    await fill();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      pt.PasswordChange.failure,
    );
  });
});

describe("API token creation", () => {
  const secret = "vtl_synthetic_secret";
  const setPending = vi.fn(),
    complete = vi.fn();
  const setup = () => {
    setPending.mockReset();
    complete.mockReset();
    renderUi(
      <FormDialogContext
        value={{
          container: null,
          pending: false,
          preserveRoute: true,
          close: vi.fn(),
          setPending,
          complete,
        }}
      >
        <CreateToken scopes={["accounts", "ledger"]} />
      </FormDialogContext>,
    );
    return userEvent.setup();
  };
  const create = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: pt.Settings.tokenCreate }));
  it("needs at least one scope", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup();
    await user.type(screen.getByLabelText(pt.Settings.tokenName), "Planilha");
    await create(user);
    expect(screen.getByText(pt.Settings.tokenScopeRequired)).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
  });
  it("asks only for what was checked, expiring 90 days out by default", async () => {
    const spy = stubFetch(jsonResponse({ token: secret }));
    const user = setup();
    await user.type(screen.getByLabelText(pt.Settings.tokenName), " Planilha ");
    await user.click(screen.getByLabelText(pt.Settings.scope_ledger));
    await create(user);
    await screen.findByText(secret);
    const body = sentBody(spy);
    expect(body).toMatchObject({ name: "Planilha", scopes: ["ledger"] });
    const days = (new Date(body.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(90);
  });
  it("shows the secret once and holds the dialog until acknowledged", async () => {
    stubFetch(jsonResponse({ token: secret }));
    const user = setup();
    await user.type(screen.getByLabelText(pt.Settings.tokenName), "Planilha");
    await user.click(screen.getByLabelText(pt.Settings.scope_ledger));
    await create(user);
    await screen.findByText(secret);
    expect(screen.getByText(pt.Settings.tokenOnce)).toBeVisible();
    expect(setPending).toHaveBeenLastCalledWith(true);
    expect(complete).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: pt.Settings.tokenDone }),
    );
    expect(setPending).toHaveBeenLastCalledWith(false);
    expect(complete).toHaveBeenCalledWith(pt.Settings.tokenCreated);
    expect(navigation.router.refresh).toHaveBeenCalled();
  });
  it("keeps the form and reveals nothing when creation fails", async () => {
    stubFetch(jsonResponse({}, 429));
    const user = setup();
    await user.type(screen.getByLabelText(pt.Settings.tokenName), "Planilha");
    await user.click(screen.getByLabelText(pt.Settings.scope_ledger));
    await create(user);
    await screen.findByRole("alert");
    expect(screen.getByLabelText(pt.Settings.tokenName)).toBeInTheDocument();
    expect(screen.queryByText(pt.Settings.tokenOnce)).toBeNull();
  });
  it("revokes after confirming, and keeps the dialog on failure", async () => {
    const spy = stubFetch(jsonResponse({}, 503), jsonResponse({ id: "t1" }));
    renderUi(<RevokeToken id="t1" name="Planilha" />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: pt.Settings.tokenRevoke }),
    );
    const confirm = screen
      .getAllByRole("button", { name: pt.Settings.tokenRevoke, ...hidden })
      .at(-1)!;
    await user.click(confirm);
    await screen.findByRole("alert", hidden);
    expect(document.querySelector("dialog")).toHaveAttribute(
      "data-state",
      "open",
    );
    await user.click(confirm);
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(spy.mock.calls[1]![0]).toBe("/api/tokens/t1");
    expect(spy.mock.calls[1]![1]!.method).toBe("DELETE");
  });
});

describe("Delta against the reference period", () => {
  const change = { amount: "-50.00", percent: "-25.0" };
  it("renders nothing without a comparison", () => {
    const { container } = renderUi(<Delta change={null} rising="good" />);
    expect(container).toBeEmptyDOMElement();
  });
  it.each([
    ["a fall in expense", "bad", "text-success"],
    ["a fall in income", "good", "text-danger"],
  ] as const)("reads %s by what it means", (_, rising, tone) => {
    const { container } = renderUi(<Delta change={change} rising={rising} />);
    expect(container.querySelector("svg")).toHaveClass(tone);
  });
  it("shows the magnitude and percent, with the direction in words", () => {
    const { container } = renderUi(<Delta change={change} rising="bad" />);
    expect(container.textContent).toContain(pt.OverviewExtras.deltaDown);
    expect(container.textContent).toMatch(/50,00/u);
    expect(container.textContent).toMatch(/25\s?%/u);
    expect(container.textContent).not.toContain("-");
  });
  it("omits a percent that has no base", () => {
    const { container } = renderUi(
      <Delta change={{ amount: "50.00", percent: null }} rising="good" />,
    );
    expect(container.textContent).not.toContain("%");
    expect(container.textContent).toContain(pt.OverviewExtras.deltaUp);
  });
  it("says equal for no change", () => {
    renderUi(
      <Delta change={{ amount: "0.00", percent: "0.0" }} rising="good" />,
    );
    expect(screen.getByText(pt.OverviewExtras.deltaSame)).toBeVisible();
  });
  it("reveals neither direction nor percent in privacy mode", () => {
    const { container } = renderUi(<Delta change={change} rising="bad" />, {
      hidden: true,
    });
    expect(container.textContent).not.toMatch(/\d/u);
    expect(container.textContent).not.toContain(pt.OverviewExtras.deltaDown);
    expect(container.querySelector(".text-success, .text-danger")).toBeNull();
  });
  it("does not reveal an unchanged value in privacy mode", () => {
    const { container } = renderUi(
      <Delta change={{ amount: "0.00", percent: "0.0" }} rising="good" />,
      { hidden: true },
    );
    expect(container.textContent).not.toContain(pt.OverviewExtras.deltaSame);
  });
});

describe("EntryDelete", () => {
  const setup = (props = {}) => {
    renderUi(
      <EntryDelete
        id="e1"
        version={4}
        reconciled={false}
        merged={false}
        backHref="/app/transactions?from=x"
        {...props}
      />,
      { toaster: true },
    );
    return userEvent.setup();
  };
  const trigger = () =>
    screen.getByRole("button", { name: pt.LedgerExtras.delete });
  const confirm = (name = pt.LedgerExtras.deleteConfirm) =>
    screen.getByRole("button", { name, ...hidden });
  it("sends the version it read and returns to the list with its filters", async () => {
    const spy = stubFetch(jsonResponse({ id: "e1" }));
    const user = setup();
    await user.click(trigger());
    await user.click(confirm());
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/app/transactions?from=x",
      ),
    );
    expect(sentBody(spy)).toEqual({ version: 4 });
    // The confirmation outlives the page that asked for the deletion.
    expect(await screen.findByText("Lançamento apagado.")).toBeVisible();
  });
  it("restores the same record on Undo, after the page has gone", async () => {
    const spy = stubFetch(
      jsonResponse({ id: "e1" }),
      jsonResponse({ entry: { id: "e1", version: 6 } }),
    );
    const user = setup();
    await user.click(trigger());
    await user.click(confirm());
    await user.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(await screen.findByText("Lançamento restaurado.")).toBeVisible();
    expect(spy.mock.calls[1]![0]).toBe("/api/ledger/entries/e1/restore");
    expect(sentBody(spy, 1)).toEqual({ version: 4 });
  });
  it("says so when the deletion cannot be undone", async () => {
    stubFetch(jsonResponse({ id: "e1" }), jsonResponse({}, 409));
    const user = setup();
    await user.click(trigger());
    await user.click(confirm());
    await user.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(await screen.findByText(pt.Shared.undoFailed)).toBeVisible();
    expect(screen.queryByText("Lançamento restaurado.")).toBeNull();
  });
  it("requires an explicit confirmation for a conciliated movement", async () => {
    const spy = stubFetch(jsonResponse({ id: "e1" }));
    const user = setup({ reconciled: true });
    await user.click(trigger());
    expect(
      screen.getByText(pt.LedgerExtras.deleteReconciledNote),
    ).toBeVisible();
    await user.click(confirm(pt.LedgerExtras.deleteReconciledConfirm));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toEqual({ version: 4, confirmReconciled: true });
  });
  it("warns about a merged transfer", async () => {
    const user = setup({ merged: true });
    await user.click(trigger());
    expect(screen.getByText(pt.LedgerExtras.deleteMergedNote)).toBeVisible();
  });
  it("stays on the page when it fails", async () => {
    stubFetch(jsonResponse({}, 409));
    const user = setup();
    await user.click(trigger());
    await user.click(confirm());
    await screen.findByRole("alert", hidden);
    expect(navigation.router.push).not.toHaveBeenCalled();
  });
});
