import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { FormDialogContext } from "@/components/ui/form-dialog-context";
import { LoginForm } from "@/modules/access/components/login-form";
import {
  ResourceForm,
  normalizeMoney,
  type Field,
} from "@/components/forms/resource-form";
import { RegisterForm } from "@/modules/access/components/register-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { EntityStore } from "@/lib/entity-store";
import type { AccountView } from "@/modules/accounts/domain/account";
import {
  cachedRead,
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";
import { CardForm } from "@/modules/cards/components/card-form";

describe("LoginForm", () => {
  const assign = vi.fn();
  beforeEach(() => {
    assign.mockReset();
    vi.stubGlobal("location", {
      origin: "http://vintilha.test",
      assign,
      protocol: "http:",
    });
  });
  async function signIn() {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.test");
    await user.type(
      screen.getByLabelText("Senha", { selector: "input" }),
      "senha-sintetica",
    );
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    return user;
  }
  it("signs in and leaves by a full navigation, discarding client state", async () => {
    const spy = stubFetch(jsonResponse({ user: {} }));
    renderUi(<LoginForm />);
    await signIn();
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("http://vintilha.test/access"),
    );
    expect(spy.mock.calls[0]![0]).toBe("/api/auth/sign-in/email");
    expect(sentBody(spy)).toEqual({
      email: "pessoa@exemplo.test",
      password: "senha-sintetica",
    });
  });
  it("stays busy while the browser leaves, inviting no second attempt", async () => {
    stubFetch(jsonResponse({}));
    renderUi(<LoginForm />);
    await signIn();
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(screen.getByRole("group")).toBeDisabled();
  });
  it("says the pair is wrong without revealing which part", async () => {
    stubFetch(jsonResponse({ message: "user not found" }, 401));
    renderUi(<LoginForm />);
    await signIn();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("E-mail ou senha incorretos.");
    expect(alert).not.toHaveTextContent("user not found");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(assign).not.toHaveBeenCalled();
  });
  it("recovers from a network failure and lets the user try again", async () => {
    stubFetch(new Error("offline"), jsonResponse({}));
    renderUi(<LoginForm />);
    const user = await signIn();
    // Our own failure is never blamed on what was typed.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível concluir. Tente novamente em alguns minutos.",
    );
    expect(screen.getByRole("group")).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(assign).toHaveBeenCalled());
  });
  describe("second factor", () => {
    async function challenge(...answers: Response[]) {
      const spy = stubFetch(
        jsonResponse({ twoFactorRedirect: true }),
        ...answers,
      );
      renderUi(<LoginForm />);
      const user = await signIn();
      await screen.findByLabelText("Código do autenticador");
      return { spy, user };
    }
    it("asks for the code without leaving the page", async () => {
      await challenge();
      expect(assign).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("E-mail")).toBeNull();
      expect(screen.getByLabelText("Código do autenticador")).toHaveAttribute(
        "maxlength",
        "6",
      );
    });
    it("verifies the authenticator code", async () => {
      const { spy, user } = await challenge(jsonResponse({ ok: true }));
      await user.type(
        screen.getByLabelText("Código do autenticador"),
        "123456",
      );
      await user.click(screen.getByRole("button", { name: "Verificar" }));
      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(spy.mock.calls[1]![0]).toBe("/api/auth/two-factor/verify-totp");
      expect(sentBody(spy, 1)).toEqual({ code: "123456" });
    });
    it("can use a recovery code instead", async () => {
      const { spy, user } = await challenge(jsonResponse({ ok: true }));
      await user.click(
        screen.getByRole("button", { name: "Usar código de recuperação" }),
      );
      await user.type(
        screen.getByLabelText("Código de recuperação"),
        "recovery-code-longo",
      );
      await user.click(screen.getByRole("button", { name: "Verificar" }));
      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(spy.mock.calls[1]![0]).toBe(
        "/api/auth/two-factor/verify-backup-code",
      );
    });
    it("reports a wrong code and keeps the challenge open", async () => {
      const { user } = await challenge(jsonResponse({}, 401));
      await user.type(
        screen.getByLabelText("Código do autenticador"),
        "000000",
      );
      await user.click(screen.getByRole("button", { name: "Verificar" }));
      await screen.findByRole("alert");
      expect(
        screen.getByLabelText("Código do autenticador"),
      ).toBeInTheDocument();
    });
  });
});

describe("ResourceForm", () => {
  const fields: Field[] = [
    { name: "name", label: "Nome", type: "text", max: 10 },
    { name: "note", label: "Nota", type: "text", optional: true },
    { name: "limit", label: "Limite", type: "money" },
    {
      name: "quantity",
      label: "Quantidade",
      type: "decimal",
      places: 4,
      positive: true,
      optional: true,
    },
    {
      name: "count",
      label: "Parcelas",
      type: "integer",
      min: 1,
      max: 12,
      optional: true,
    },
    {
      name: "extra",
      label: "Só com limite",
      type: "text",
      optional: true,
      when: (values) => values.limit === "9.99",
    },
  ];
  const initial = {
    name: "",
    note: "",
    limit: "",
    quantity: "",
    count: "",
    extra: "",
  };
  const setup = (props: Partial<Parameters<typeof ResourceForm>[0]> = {}) => {
    const build = vi.fn((values, requestId) => ({ ...values, requestId }));
    renderUi(
      <ResourceForm
        id="f"
        fields={fields}
        initial={initial}
        endpoint="/api/x"
        method="POST"
        build={build}
        submitLabel="Salvar"
        savingLabel="Salvando"
        savedLabel="Salvo"
        invalidLabel="Inválido"
        reviewHref="/app/x"
        {...props}
      />,
      { toaster: true },
    );
    return { build, user: userEvent.setup() };
  };
  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Salvar" }));
  async function fillValid(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("Nome"), "Meta");
    await user.type(screen.getByLabelText("Limite"), "1000");
  }
  it("does not send anything while required fields are empty", async () => {
    const spy = stubFetch(jsonResponse({}));
    const { user } = setup();
    await submit(user);
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getAllByText("Inválido")).toHaveLength(2);
    expect(screen.getByLabelText("Nome")).toHaveFocus();
  });
  it.each([
    ["zero when positive is required", "Quantidade", "0"],
    ["too many decimal places", "Quantidade", "1,23456"],
    ["letters in a decimal", "Quantidade", "abc"],
    ["below the minimum", "Parcelas", "0"],
    ["above the maximum", "Parcelas", "13"],
    ["a fraction in an integer", "Parcelas", "1.5"],
  ])("rejects %s", async (_, label, value) => {
    const spy = stubFetch(jsonResponse({}));
    const { user } = setup();
    await fillValid(user);
    await user.type(screen.getByLabelText(label), value);
    await submit(user);
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(
      /inválido/iu,
    );
  });
  it("sends a comma decimal that the server will read exactly", () => {
    expect(normalizeMoney(" 1 234,50 ")).toBe("1234.50");
  });
  it("sends what build returns and refreshes the page", async () => {
    const spy = stubFetch(jsonResponse({ id: "1" }));
    const { user } = setup();
    await fillValid(user);
    await submit(user);
    await screen.findByText("Salvo");
    expect(sentBody(spy)).toMatchObject({ name: "Meta", limit: "10.00" });
    expect(navigation.router.refresh).toHaveBeenCalled();
  });
  it("leaves the confirmation to the dialog, so it is announced once", async () => {
    stubFetch(jsonResponse({}));
    const complete = vi.fn();
    renderUi(
      <FormDialogContext
        value={{
          container: null,
          pending: false,
          preserveRoute: true,
          close: vi.fn(),
          setPending: vi.fn(),
          complete,
        }}
      >
        <ResourceForm
          id="f"
          fields={[{ name: "name", label: "Nome", type: "text" }]}
          initial={{ name: "" }}
          endpoint="/api/x"
          method="POST"
          build={(values) => values}
          submitLabel="Salvar"
          savingLabel="Salvando"
          savedLabel="Salvo"
          invalidLabel="Inválido"
          reviewHref="/app/x"
        />
      </FormDialogContext>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nome"), "x");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(complete).toHaveBeenCalledWith("Salvo"));
    expect(screen.queryByText("Salvo")).toBeNull();
  });
  it("shows a field only while its condition holds", async () => {
    const { user } = setup();
    expect(screen.queryByLabelText("Só com limite")).toBeNull();
    await user.type(screen.getByLabelText("Limite"), "999");
    expect(screen.getByLabelText("Só com limite")).toBeInTheDocument();
  });
  it("does not validate a hidden field", async () => {
    const spy = stubFetch(jsonResponse({}));
    const { user } = setup({
      fields: [
        { name: "name", label: "Nome", type: "text" },
        { name: "extra", label: "Oculto", type: "text", when: () => false },
      ],
    });
    await user.type(screen.getByLabelText("Nome"), "x");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
  });
  it("reuses the same request id on a retry, and a new one after success", async () => {
    const spy = stubFetch(
      jsonResponse({}, 503),
      jsonResponse({ ok: 1 }),
      jsonResponse({ ok: 2 }),
    );
    const { user } = setup({ idempotent: true });
    await fillValid(user);
    await submit(user);
    await screen.findByRole("alert");
    await submit(user);
    await screen.findByText("Salvo");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    const [first, retry, next] = [0, 1, 2].map((call) => sentBody(spy, call));
    expect(retry.requestId).toBe(first.requestId);
    expect(next.requestId).not.toBe(first.requestId);
  });
  it("redirects to the created resource", async () => {
    stubFetch(jsonResponse({ id: "42" }));
    const { user } = setup({
      redirectTo: (result) => `/app/x/${(result as { id: string }).id}`,
    });
    await fillValid(user);
    await submit(user);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith("/app/x/42"),
    );
  });
  it("clears the form when asked", async () => {
    stubFetch(jsonResponse({}));
    const { user } = setup({ resetOnSuccess: true });
    await fillValid(user);
    await submit(user);
    await screen.findByText("Salvo");
    expect(screen.getByLabelText("Nome")).toHaveValue("");
  });
  it("explains a failure the form understands", async () => {
    stubFetch(jsonResponse({}, 409));
    const { user } = setup({
      failureMessage: (failure) =>
        failure === "conflict" ? "Já existe" : null,
    });
    await fillValid(user);
    await submit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe");
  });
  it("keeps typed values after a failure", async () => {
    stubFetch(jsonResponse({}, 503));
    const { user } = setup();
    await fillValid(user);
    await submit(user);
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Nome")).toHaveValue("Meta");
  });
});

describe("AccountForm", () => {
  const account = {
    id: "acc-1",
    version: 3,
    nickname: "Corrente",
    institutionId: null,
    type: "checking",
    currency: "USD",
    maskedIdentifier: null,
    favorite: false,
    archived: false,
  } as unknown as AccountView;
  const setup = (existing?: AccountView) => {
    renderUi(<AccountForm account={existing} basePath="/app" apiPath="/api" />);
    return userEvent.setup();
  };
  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: /salvar/iu }));
  type User = ReturnType<typeof userEvent.setup>;
  /** The place first; a bank out of the list is the one that asks for a name. */
  const choose = async (user: User, place = "Não está na lista") => {
    if (place === "Não está na lista")
      await user.click(screen.getByRole("button", { name: "Outro banco" }));
    await user.click(screen.getByRole("button", { name: place }));
  };
  const openLine = (user: User, name: RegExp) =>
    user.click(screen.getByRole("button", { name }));
  const rename = async (user: User, name: string) => {
    await openLine(user, /^Nome/u);
    await user.clear(screen.getByLabelText("Nome da conta"));
    if (name) await user.type(screen.getByLabelText("Nome da conta"), name);
    await submit(user);
  };
  it("records today's balance with the new account", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "acc-9" } }, 201));
    const user = setup();
    await choose(user, "Nubank");
    await user.type(screen.getByLabelText(/^Saldo de hoje/u), "123456");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy)).toMatchObject({
      nickname: "Conta Nubank",
      institutionId: "nubank",
      type: "checking",
    });
    expect(sentBody(spy)).not.toHaveProperty("openingBalance");
    expect(spy.mock.calls[1]![0]).toBe("/api/accounts/acc-9/balance");
    expect(sentBody(spy, 1)).toMatchObject({
      version: null,
      amount: "1234.56",
      note: "",
    });
  });
  it("records a balance below zero without needing a minus key", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "acc-9" } }, 201));
    const user = setup();
    await choose(user, "Nubank");
    await user.click(screen.getByLabelText("Está no negativo"));
    await user.type(screen.getByLabelText(/^Saldo de hoje/u), "5000");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy, 1)).toMatchObject({ amount: "-50.00" });
  });
  it("says that the account exists when only the balance failed", async () => {
    stubFetch(
      jsonResponse({ account: { id: "acc-9" } }, 201),
      jsonResponse({}, 503),
    );
    const complete = vi.fn();
    renderUi(
      <FormDialogContext
        value={{
          container: null,
          pending: false,
          preserveRoute: true,
          close: vi.fn(),
          setPending: vi.fn(),
          complete,
        }}
      >
        <AccountForm basePath="/app" apiPath="/api" />
      </FormDialogContext>,
    );
    const user = userEvent.setup();
    await choose(user, "Nubank");
    await user.type(screen.getByLabelText(/^Saldo de hoje/u), "100");
    await submit(user);
    await waitFor(() =>
      expect(complete).toHaveBeenCalledWith(
        expect.stringMatching(/^Conta criada, mas o saldo não foi salvo/u),
      ),
    );
  });
  it("does not ask for a balance when editing or send one left empty", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "acc-9" } }, 201));
    const user = setup();
    await choose(user, "Nubank");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    cleanup();
    setup(account);
    expect(screen.queryByLabelText(/^Saldo de hoje/u)).toBeNull();
  });
  it("takes money in hand as an account of its own type", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "acc-9" } }, 201));
    const user = setup();
    await choose(user, "Dinheiro vivo");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(sentBody(spy)).toMatchObject({
      nickname: "Dinheiro vivo",
      institutionId: null,
      type: "cash",
    });
  });
  it("requires a nickname and does not send a blank one", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup();
    await choose(user);
    await user.type(screen.getByLabelText("Nome da conta"), "   ");
    await submit(user);
    expect(await screen.findByText("Dê um nome à conta.")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText("Nome da conta")).toHaveFocus(),
    );
    expect(spy).not.toHaveBeenCalled();
  });
  it.each(["12a", "1", "1234567-"])(
    "refuses %s as a masked identifier",
    async (value) => {
      const spy = stubFetch(jsonResponse({}));
      const user = setup(account);
      await openLine(user, /^Final da conta/u);
      await user.type(
        screen.getByLabelText("Finais da conta (opcional)"),
        value,
      );
      await submit(user);
      expect(
        await screen.findByText(/^Use só os finais: de 2 a 6 dígitos/u),
      ).toBeVisible();
      expect(screen.getByLabelText("Finais da conta (opcional)")).toBeInvalid();
      expect(spy).not.toHaveBeenCalled();
    },
  );
  it("creates with an idempotency key and normalized details", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "new" } }, 201));
    const user = setup();
    await choose(user);
    await user.type(screen.getByLabelText("Nome da conta"), "  Poupança  ");
    await openLine(user, /^Final da conta/u);
    await user.type(
      screen.getByLabelText("Finais da conta (opcional)"),
      "1234-X",
    );
    await user.click(screen.getByRole("button", { name: "Favorita" }));
    await submit(user);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith("/app/accounts/new"),
    );
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe("/api/accounts");
    expect(init!.method).toBe("POST");
    expect(
      (init!.headers as Record<string, string>)["Idempotency-Key"],
    ).toBeTruthy();
    expect(sentBody(spy)).toEqual({
      nickname: "Poupança",
      institutionId: null,
      type: "checking",
      maskedIdentifier: "1234-X",
      currency: "BRL",
      favorite: true,
    });
  });
  it("discards cached accounts and balances after a confirmed creation", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(cachedRead("accounts"), [
      { id: "synthetic-old-account" },
    ]);
    queryClient.setQueryData(cachedRead("balances"), [
      { accountId: "synthetic-old-account", balance: "10.00" },
    ]);
    stubFetch(jsonResponse({ account: { id: "synthetic-new-account" } }, 201));
    renderUi(<AccountForm basePath="/app" apiPath="/api" />, { queryClient });
    const user = userEvent.setup();
    await choose(user, "Nubank");
    await submit(user);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/app/accounts/synthetic-new-account",
      ),
    );
    expect(queryClient.getQueryData(cachedRead("accounts"))).toBeUndefined();
    expect(queryClient.getQueryData(cachedRead("balances"))).toBeUndefined();
  });
  it("keeps cached accounts when the server rejects an edit", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(cachedRead("accounts"), [
      { id: "acc-1", nickname: "Corrente" },
    ]);
    stubFetch(jsonResponse({ error: "conflict" }, 409));
    renderUi(<AccountForm account={account} basePath="/app" apiPath="/api" />, {
      queryClient,
    });
    await rename(userEvent.setup(), "Renomeada");
    await screen.findByRole("alert");
    expect(queryClient.getQueryData(cachedRead("accounts"))).toEqual([
      { id: "acc-1", nickname: "Corrente" },
    ]);
  });
  it("discards cached accounts and balances after a confirmed edit", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(cachedRead("accounts"), [
      { id: "acc-1", nickname: "Corrente" },
    ]);
    queryClient.setQueryData(cachedRead("balances"), [
      { accountId: "acc-1", balance: "10.00" },
    ]);
    queryClient.setQueryData(cachedRead("imports"), {
      batches: [{ id: "batch-1" }],
      accounts: [{ id: "acc-1", nickname: "Corrente" }],
      cards: [],
    });
    stubFetch(jsonResponse({ account: { id: "acc-1" } }));
    renderUi(<AccountForm account={account} basePath="/app" apiPath="/api" />, {
      queryClient,
    });
    const user = userEvent.setup();
    await rename(user, "Renomeada");
    await waitFor(() => expect(navigation.router.refresh).toHaveBeenCalled());
    expect(queryClient.getQueryData(cachedRead("accounts"))).toBeUndefined();
    expect(queryClient.getQueryData(cachedRead("balances"))).toBeUndefined();
    expect(queryClient.getQueryData(cachedRead("imports"))).toBeUndefined();
  });
  it("retries a failed creation with the same idempotency key", async () => {
    const spy = stubFetch(
      new Error("offline"),
      jsonResponse({ account: { id: "n" } }),
    );
    const user = setup();
    await choose(user, "Nubank");
    await submit(user);
    await screen.findByRole("alert");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    const key = (call: number) =>
      (spy.mock.calls[call]![1]!.headers as Record<string, string>)[
        "Idempotency-Key"
      ];
    expect(key(1)).toBe(key(0));
  });
  it("edits with the version it read and cannot change the currency", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "acc-1" } }));
    const user = setup(account);
    await rename(user, "Renomeada");
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/accounts/acc-1");
    expect(spy.mock.calls[0]![1]!.method).toBe("PATCH");
    expect(sentBody(spy)).toMatchObject({
      action: "edit",
      version: 3,
      details: { nickname: "Renomeada", currency: "USD" },
    });
    expect(screen.getByText("Dólar americano")).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "Moeda" })).toBeNull();
  });
  it("saves one line after another over the version the last one answered", async () => {
    const spy = stubFetch(
      jsonResponse({ account: { id: "acc-1", version: 4 } }),
    );
    const user = setup(account);
    await rename(user, "Renomeada");
    expect(await screen.findByText("Conta salva.")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Nome/u })).toHaveFocus(),
    );
    await user.click(screen.getByRole("button", { name: "Favorita" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy, 1)).toMatchObject({
      version: 4,
      details: { favorite: true },
    });
  });
  it("closes a line left as it was without sending anything", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup(account);
    await user.click(screen.getByRole("combobox", { name: "Tipo" }));
    await user.click(
      await screen.findByRole("option", { name: "Conta corrente" }),
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    await openLine(user, /^Nome/u);
    await user.keyboard("x{Escape}");
    expect(screen.queryByLabelText("Nome da conta")).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
  it.each([
    [409, /mudou/iu],
    [503, /./u],
  ])("shows a focused alert on HTTP %i", async (status, text) => {
    stubFetch(jsonResponse({}, status));
    const user = setup(account);
    await rename(user, "Renomeada");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(text);
    await waitFor(() => expect(alert).toHaveFocus());
    // What was typed is still in the open line.
    expect(screen.getByLabelText("Nome da conta")).toHaveValue("Renomeada");
  });
});

describe("BalanceReferenceForm cache propagation", () => {
  it("discards cached balances only after the server confirms the reference", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(cachedRead("balances"), [
      { accountId: "synthetic-account", balance: "10.00" },
    ]);
    const spy = stubFetch(
      jsonResponse({ error: "conflict" }, 409),
      jsonResponse({
        summary: { accountId: "synthetic-account", balance: "100.00" },
      }),
    );
    renderUi(
      <BalanceReferenceForm
        accountId="synthetic-account"
        reference={null}
        today="2026-11-10"
      />,
      { queryClient },
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Saldo nessa data (R$)"), "10000");
    await user.click(
      screen.getByRole("button", { name: "Salvar saldo inicial" }),
    );
    await screen.findByRole("alert");
    expect(queryClient.getQueryData(cachedRead("balances"))).toEqual([
      { accountId: "synthetic-account", balance: "10.00" },
    ]);
    await user.click(
      screen.getByRole("button", { name: "Salvar saldo inicial" }),
    );
    await waitFor(() =>
      expect(queryClient.getQueryData(cachedRead("balances"))).toBeUndefined(),
    );
    expect(spy.mock.calls[1]?.[0]).toBe(
      "/api/accounts/synthetic-account/balance",
    );
    expect(spy.mock.calls[1]?.[1]?.method).toBe("PUT");
  });
  it("leaves the confirmation to the dialog, so it is announced once", async () => {
    stubFetch(
      jsonResponse({
        summary: { accountId: "synthetic-account", balance: "100.00" },
      }),
    );
    const complete = vi.fn();
    renderUi(
      <FormDialogContext
        value={{
          container: null,
          pending: false,
          preserveRoute: true,
          close: vi.fn(),
          setPending: vi.fn(),
          complete,
        }}
      >
        <BalanceReferenceForm
          accountId="synthetic-account"
          reference={null}
          today="2026-11-10"
        />
      </FormDialogContext>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Saldo nessa data (R$)"), "10000");
    await user.click(
      screen.getByRole("button", { name: "Salvar saldo inicial" }),
    );
    await waitFor(() =>
      expect(complete).toHaveBeenCalledWith(
        "Saldo inicial salvo. O saldo foi recalculado.",
      ),
    );
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("EntryForm", () => {
  const brl = {
    id: "11111111-1111-4111-8111-111111111111",
    nickname: "Conta Real",
    currency: "BRL",
    archived: false,
    version: 1,
  } as unknown as AccountView;
  const usd = {
    ...brl,
    id: "22222222-2222-4222-8222-222222222222",
    nickname: "Conta Dólar",
    currency: "USD",
  } as AccountView;
  const setup = (props: Partial<Parameters<typeof EntryForm>[0]> = {}) => {
    renderUi(<EntryForm accounts={[brl, usd]} labels={[]} {...props} />);
    return userEvent.setup();
  };
  const dateField = () => screen.getByRole("textbox", { name: "Data" });
  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole("textbox", { name: /valor/iu }), "12345");
    await user.type(dateField(), "10102026");
    fireEvent.blur(dateField());
    await user.type(screen.getByLabelText("Descrição"), "Mercado Sintético");
  }
  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Salvar lançamento" }));
  it("names the type of one record in the singular", async () => {
    const user = setup();
    const type = screen.getByRole("combobox", { name: "Tipo" });
    expect(type).toHaveTextContent(/^Despesa$/u);
    type.focus();
    await user.keyboard("{Enter}");
    expect(
      (await screen.findAllByRole("option")).map((item) => item.textContent),
    ).toEqual(expect.arrayContaining(["Receita", "Despesa", "Reembolso"]));
  });
  it("names the date and the account by their side only in a transfer", async () => {
    const user = setup();
    expect(screen.getByRole("textbox", { name: "Data" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Conta" })).toBeVisible();
    screen.getByRole("combobox", { name: "Tipo" }).focus();
    await user.keyboard("{Enter}");
    await user.click(
      await screen.findByRole("option", { name: "Transferência própria" }),
    );
    expect(
      screen.getByRole("textbox", { name: "Data na conta de origem" }),
    ).toBeVisible();
    expect(
      screen.getByRole("combobox", { name: "Conta de origem" }),
    ).toBeVisible();
  });
  it("does not send an incomplete movement and marks the fields", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup();
    await submit(user);
    expect(
      await screen.findByText("Informe um valor maior que zero."),
    ).toBeVisible();
    expect(screen.getByText("Escreva uma descrição.")).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
  });
  it("starts on today's date in Brazil", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-11T01:00:00Z"));
    try {
      setup();
      expect(dateField()).toHaveValue("10/11/2026");
    } finally {
      vi.useRealTimers();
    }
  });
  it("points card purchases to the card, and only for new expenses", async () => {
    const user = setup();
    expect(screen.getByRole("link", { name: "Abrir cartões" })).toHaveAttribute(
      "href",
      "/app/cards",
    );
    screen.getByRole("combobox", { name: "Tipo" }).focus();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("option", { name: /^Receita/u }));
    expect(screen.queryByRole("link", { name: "Abrir cartões" })).toBeNull();
  });
  it("warns that a movement before the opening balance stays out of the balance", async () => {
    serveEntities({
      "balances.references": [
        {
          id: brl.id,
          version: 1,
          date: "2026-10-15",
          amount: "100.00",
          note: "",
          recordedAt: "2026-10-15T12:00:00Z",
          history: [],
        },
      ],
    });
    const entityStore = new EntityStore();
    await entityStore.ensure(["balances.references"]);
    renderUi(<EntryForm accounts={[brl]} labels={[]} />, { entityStore });
    const user = userEvent.setup();
    const warning = /não muda o saldo/u;
    await user.type(dateField(), "15102026");
    expect(screen.queryByText(warning)).toBeNull();
    await user.type(dateField(), "14102026");
    expect(screen.getByText(warning)).toHaveTextContent(
      "Antes do saldo inicial de Conta Real, de 15 de out. de 2026",
    );
  });
  it("sends an exact amount, taking the currency from the account", async () => {
    const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ fixedAccountId: usd.id });
    await fill(user);
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    const { requestId, details } = sentBody(spy);
    expect(requestId).toBeTruthy();
    expect(details).toMatchObject({
      kind: "expense",
      amount: "123.45",
      currency: "USD",
      accountId: usd.id,
      date: "2026-10-10",
      description: "Mercado Sintético",
      destinationAccountId: null,
      splits: null,
    });
  });
  it("goes to the movement afterwards, keeping the list's filters", async () => {
    stubFetch(jsonResponse({ entry: { id: "e1" } }, 201));
    const user = setup({ returnQuery: "from=2026-10-01" });
    await fill(user);
    await submit(user);
    await waitFor(() =>
      expect(navigation.router.push).toHaveBeenCalledWith(
        "/app/transactions/e1?from=2026-10-01",
      ),
    );
  });
  it("keeps the same request id when retrying, so nothing is recorded twice", async () => {
    const spy = stubFetch(
      jsonResponse({}, 503),
      jsonResponse({ entry: { id: "e1" } }, 201),
    );
    const user = setup();
    await fill(user);
    await submit(user);
    await screen.findByRole("alert");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(sentBody(spy, 1).requestId).toBe(sentBody(spy, 0).requestId);
  });
  describe("editing", () => {
    const entry = {
      id: "e1",
      version: 7,
      kind: "expense",
      amount: "50.00",
      currency: "BRL",
      accountId: brl.id,
      destinationAccountId: null,
      date: "2026-10-01",
      destinationDate: null,
      description: "Existente",
      payee: "",
      notes: "",
      categoryId: null,
      tagIds: [],
      status: "posted",
      direction: null,
      splits: null,
    };
    it("sends the version it read", async () => {
      const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }));
      const user = setup({ entry: entry as never });
      await submit(user);
      await waitFor(() => expect(spy).toHaveBeenCalled());
      expect(spy.mock.calls[0]![0]).toBe("/api/ledger/entries/e1");
      expect(sentBody(spy).version).toBe(7);
    });
    it("cannot change the nature of a recorded movement", () => {
      setup({ entry: entry as never });
      expect(screen.getByRole("combobox", { name: "Tipo" })).toBeDisabled();
    });
    it("asks before changing a conciliated movement", async () => {
      const spy = stubFetch(jsonResponse({ entry: { id: "e1" } }));
      const user = setup({
        entry: { ...entry, reconciliationId: "r1" } as never,
      });
      await submit(user);
      await waitFor(() =>
        expect(document.querySelector("dialog")).toBeInTheDocument(),
      );
      expect(spy).not.toHaveBeenCalled();
    });
  });
});

describe("RegisterForm", () => {
  const assign = vi.fn();
  beforeEach(() => {
    assign.mockReset();
    vi.stubGlobal("location", {
      origin: "http://vintilha.test",
      assign,
      protocol: "http:",
    });
  });
  const submit = async () => {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Nome"), "Pessoa");
    await user.type(screen.getByLabelText("E-mail"), "pessoa@exemplo.test");
    await user.type(
      screen.getByLabelText("Senha", { selector: "input" }),
      "uma frase sintética",
    );
    await user.click(screen.getByRole("button", { name: "Criar conta" }));
  };
  it("creates the account, enters with it and leaves by a full navigation", async () => {
    const spy = stubFetch(jsonResponse({ created: true }, 201));
    renderUi(<RegisterForm />);
    await submit();
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("http://vintilha.test/access"),
    );
    expect(spy.mock.calls.map(([url]) => url)).toEqual([
      "/api/access/registration",
      "/api/auth/sign-in/email",
    ]);
  });
  it.each([
    [400, /senha mais difícil/u],
    [409, /Já existe uma conta/u],
    [503, /Não foi possível concluir/u],
  ])("explains a %s and keeps what was typed", async (status, message) => {
    stubFetch(jsonResponse({ error: "x" }, status));
    renderUi(<RegisterForm />);
    await submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(message);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText("E-mail")).toHaveValue("pessoa@exemplo.test");
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("CardForm", () => {
  it("asks for the missing name in plain words and takes the person to it", async () => {
    const spy = stubFetch(jsonResponse({}));
    renderUi(<CardForm accounts={[]} />);
    const user = userEvent.setup();
    const tap = (name: string) =>
      user.click(screen.getByRole("button", { name }));
    await tap("Outro banco");
    await tap("Não está na lista");
    await tap("Dia 5");
    await tap("Dia 28");
    await tap("Pular por enquanto");
    await tap("Salvar cartão");
    expect(await screen.findByText("Dê um nome ao cartão.")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText("Nome do cartão")).toHaveFocus(),
    );
    expect(spy).not.toHaveBeenCalled();
  });
});
