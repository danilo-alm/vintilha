import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { FormDialogContext } from "@/components/ui/form-dialog-context";
import { LoginForm } from "@/modules/access/components/login-form";
import {
  ResourceForm,
  normalizeMoney,
  type Field,
} from "@/components/forms/resource-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import type { AccountView } from "@/modules/accounts/domain/account";
import {
  cachedRead,
  jsonResponse,
  navigation,
  renderUi,
  sentBody,
  stubFetch,
} from "./render";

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
  it("shows one generic failure that reveals nothing about the account", async () => {
    stubFetch(jsonResponse({ message: "user not found" }, 401));
    renderUi(<LoginForm />);
    await signIn();
    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent("user not found");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(assign).not.toHaveBeenCalled();
  });
  it("recovers from a network failure and lets the user try again", async () => {
    stubFetch(new Error("offline"), jsonResponse({}));
    renderUi(<LoginForm />);
    const user = await signIn();
    await screen.findByRole("alert");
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
  it("requires a nickname and does not send a blank one", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup();
    await user.type(screen.getByLabelText("Apelido da conta"), "   ");
    await submit(user);
    expect(await screen.findByText("Informe um apelido válido.")).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
  });
  it.each(["12a", "1", "1234567-8"])(
    "refuses %s as a masked identifier",
    async (value) => {
      const spy = stubFetch(jsonResponse({}));
      const user = setup();
      await user.type(screen.getByLabelText("Apelido da conta"), "Conta");
      await user.type(screen.getByPlaceholderText("1234-5"), value);
      await submit(user);
      await waitFor(() =>
        expect(screen.getByPlaceholderText("1234-5")).toBeInvalid(),
      );
      expect(spy).not.toHaveBeenCalled();
    },
  );
  it("creates with an idempotency key and normalized details", async () => {
    const spy = stubFetch(jsonResponse({ account: { id: "new" } }, 201));
    const user = setup();
    await user.type(screen.getByLabelText("Apelido da conta"), "  Poupança  ");
    await user.type(screen.getByPlaceholderText("1234-5"), "1234-X");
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
    expect(sentBody(spy)).toMatchObject({
      nickname: "Poupança",
      institutionId: null,
      maskedIdentifier: "1234-X",
      currency: "BRL",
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
    await user.type(screen.getByLabelText("Apelido da conta"), "Conta nova");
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
    await submit(userEvent.setup());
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
    await user.clear(screen.getByLabelText("Apelido da conta"));
    await user.type(screen.getByLabelText("Apelido da conta"), "Renomeada");
    await submit(user);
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
    await user.type(screen.getByLabelText("Apelido da conta"), "Conta");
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
    await user.clear(screen.getByLabelText("Apelido da conta"));
    await user.type(screen.getByLabelText("Apelido da conta"), "Renomeada");
    await submit(user);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toBe("/api/accounts/acc-1");
    expect(spy.mock.calls[0]![1]!.method).toBe("PATCH");
    expect(sentBody(spy)).toMatchObject({
      action: "edit",
      version: 3,
      details: { nickname: "Renomeada", currency: "USD" },
    });
  });
  it.each([
    [409, /mudou/iu],
    [503, /./u],
  ])("shows a focused alert on HTTP %i", async (status, text) => {
    stubFetch(jsonResponse({}, status));
    const user = setup(account);
    await submit(user);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(text);
    await waitFor(() => expect(alert.parentElement).toHaveFocus());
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
    await user.click(screen.getByRole("button", { name: "Salvar referência" }));
    await screen.findByRole("alert");
    expect(queryClient.getQueryData(cachedRead("balances"))).toEqual([
      { accountId: "synthetic-account", balance: "10.00" },
    ]);
    await user.click(screen.getByRole("button", { name: "Salvar referência" }));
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
    await user.click(screen.getByRole("button", { name: "Salvar referência" }));
    await waitFor(() =>
      expect(complete).toHaveBeenCalledWith(
        "Referência salva. O saldo foi recalculado.",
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
  const dateField = () =>
    screen.getByRole("textbox", { name: /data na conta de origem/iu });
  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole("textbox", { name: /valor/iu }), "12345");
    await user.type(dateField(), "10102026");
    fireEvent.blur(dateField());
    await user.type(screen.getByLabelText("Descrição"), "Mercado Sintético");
  }
  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Salvar lançamento" }));
  it("does not send an incomplete movement and marks the fields", async () => {
    const spy = stubFetch(jsonResponse({}));
    const user = setup();
    await submit(user);
    await waitFor(() =>
      expect(screen.getAllByText(/revise este campo/iu).length).toBeGreaterThan(
        0,
      ),
    );
    expect(spy).not.toHaveBeenCalled();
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
      expect(screen.getByRole("combobox", { name: "Natureza" })).toBeDisabled();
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
