import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LayoutDashboard, Wallet } from "lucide-react";
import { ThemeProvider } from "next-themes";
import {
  AppShell,
  PrivacyToggle,
  ThemeMenu,
} from "@/components/layout/app-shell";
import { LoginBar } from "@/modules/access/components/login-bar";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { HelpPopover } from "@/components/ui/help-popover";
import { DateField } from "@/components/ui/date-field";
import { renderToString } from "react-dom/server";
import {
  jsonResponse,
  navigation,
  Providers,
  renderUi,
  stubFetch,
} from "./render";

const items = [
  { href: "/app", label: "Visão geral", icon: LayoutDashboard },
  {
    href: "/app/accounts",
    label: "Contas",
    icon: Wallet,
    matchPrefix: true,
    section: "Dinheiro",
  },
];
const shell = (props = {}) =>
  renderUi(
    <AppShell navigation={items} account={false} homeHref="/app" {...props}>
      <p>conteúdo</p>
    </AppShell>,
  );

describe("AppShell", () => {
  it("offers a way to skip to the content", () => {
    shell();
    expect(
      screen.getByRole("link", { name: /pular|conteúdo/iu }),
    ).toHaveAttribute("href", "#main");
  });
  it("updates the bell when notifications arrive while another page is open", async () => {
    vi.useFakeTimers();
    try {
      const fetch = stubFetch(jsonResponse({ unread: 1 }));
      shell({ notifications: { href: "/app/notifications", count: 0 } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(fetch).toHaveBeenCalledWith(
        "/api/notifications/count",
        expect.objectContaining({ cache: "no-store" }),
      );
      expect(
        screen.getByRole("link", { name: "Notificações, 1 não lida" }),
      ).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });
  it("marks the current area, including its sub-pages", () => {
    navigation.pathname = "/app/accounts/123";
    shell();
    const links = screen.getAllByRole("link", { name: "Contas", hidden: true });
    expect(
      links.some((link) => link.getAttribute("aria-current") === "page"),
    ).toBe(true);
  });
  it.each(["/app/planning", "/app/planning/agenda", "/app/planning/goals"])(
    "marks at %s an area whose link opens its first page",
    (pathname) => {
      navigation.pathname = pathname;
      shell({
        navigation: [
          {
            href: "/app/planning/agenda",
            area: "/app/planning",
            label: "Planejamento",
            icon: Wallet,
            matchPrefix: true,
          },
        ],
      });
      const link = screen.getAllByRole("link", {
        name: "Planejamento",
        hidden: true,
      })[0]!;
      expect(link).toHaveAttribute("href", "/app/planning/agenda");
      expect(link).toHaveAttribute("aria-current", "page");
    },
  );
  it("does not mark an area without prefix matching on its sub-pages", () => {
    navigation.pathname = "/app/accounts";
    shell();
    for (const link of screen.getAllByRole("link", {
      name: "Visão geral",
      hidden: true,
    }))
      expect(link).not.toHaveAttribute("aria-current");
  });

  describe("an area without financial values", () => {
    const area = () =>
      shell({
        account: true,
        privacyToggle: false,
        languageMenu: true,
        accountMenu: {
          title: "Administração da plataforma",
          description: "Sem espaço financeiro.",
          links: false,
        },
      });
    it("has no privacy control, and offers the language instead", () => {
      area();
      expect(
        screen.queryByRole("button", { name: "Ocultar valores" }),
      ).toBeNull();
      expect(
        screen.getByRole("button", { name: /Idioma/u }),
      ).toBeInTheDocument();
    });
    it("describes itself in the account menu, with no way into the workspace", async () => {
      area();
      await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Menu da conta" }));
      expect(screen.getByText("Administração da plataforma")).toBeVisible();
      expect(
        screen.queryByRole("menuitem", { name: "Configurações" }),
      ).toBeNull();
      expect(document.querySelector('a[href^="/app/settings"]')).toBeNull();
      expect(
        screen.getByRole("menuitem", { name: "Sair" }),
      ).toBeInTheDocument();
    });
    it("leaves a participant's menu and controls as they were", async () => {
      shell({ account: true });
      expect(
        screen.getByRole("button", { name: "Ocultar valores" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Idioma/u })).toBeNull();
      await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Menu da conta" }));
      expect(document.querySelector('a[href="/app/settings"]')).not.toBeNull();
    });
  });

  describe("bottom navigation on narrow screens", () => {
    const tabbed = items.map((item) => ({
      ...item,
      tab: item.href === "/app" ? "Início" : undefined,
    }));
    const bar = () =>
      screen.getByRole("navigation", { name: "Áreas principais" });
    it("shows the areas that have a short name, each with its visible label", () => {
      navigation.pathname = "/app";
      shell({ navigation: tabbed });
      const links = within(bar()).getAllByRole("link");
      expect(links.map((link) => link.textContent)).toEqual(["Início"]);
      expect(links[0]).toHaveAttribute("aria-current", "page");
    });
    it("opens every area from More, named by its visible text", async () => {
      navigation.pathname = "/app/accounts/123";
      shell({ navigation: tabbed });
      expect(
        within(bar()).getByRole("link", { name: "Início" }),
      ).not.toHaveAttribute("aria-current");
      const more = within(bar()).getByRole("button", {
        name: "Mais: Abrir navegação",
      });
      expect(more).toHaveTextContent(/^Mais/u);
      await userEvent.setup().click(more);
      expect(more).toHaveAttribute("aria-expanded", "true");
      const dialog = screen
        .getByRole("heading", { name: "Áreas", hidden: true })
        .closest("dialog")!;
      expect(
        within(dialog).getByRole("link", { name: "Contas", hidden: true }),
      ).toHaveAttribute("aria-current", "page");
    });
    it("is absent when no area has a short name, leaving the top button", () => {
      shell();
      expect(
        screen.queryByRole("navigation", { name: "Áreas principais" }),
      ).toBeNull();
      expect(
        screen.getByRole("button", { name: "Abrir navegação" }),
      ).toBeInTheDocument();
    });
  });
  describe("navigation drawer (D-43)", () => {
    const openDrawer = async () => {
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Abrir navegação" }));
      return user;
    };
    const drawer = () =>
      screen
        .getByRole("heading", { name: "Áreas", hidden: true })
        .closest("dialog")!;
    it("waits for hydration before it can be pressed, so an early tap is not lost", () => {
      const html = renderToString(
        <Providers>
          <AppShell navigation={items} account={false} homeHref="/app">
            <p>conteúdo</p>
          </AppShell>
        </Providers>,
      );
      const container = document.createElement("div");
      container.innerHTML = html;
      expect(
        within(container).getByRole("button", { name: "Abrir navegação" }),
      ).toBeDisabled();
      shell();
      expect(
        screen.getByRole("button", { name: "Abrir navegação" }),
      ).toBeEnabled();
    });
    it("is closed by default", () => {
      shell();
      expect(
        screen.getByRole("button", { name: "Abrir navegação" }),
      ).toHaveAttribute("aria-expanded", "false");
    });
    it("opens with the desktop modules and their titles", async () => {
      shell();
      await openDrawer();
      const view = within(drawer());
      expect(
        view.getByRole("link", { name: "Visão geral", hidden: true }),
      ).toBeInTheDocument();
      expect(
        view.getByRole("link", { name: "Contas", hidden: true }),
      ).toBeInTheDocument();
      expect(view.getByText("Dinheiro")).toBeInTheDocument();
    });
    it("starts focus on the drawer without selecting the close button", async () => {
      shell();
      await openDrawer();
      expect(drawer()).toHaveFocus();
      expect(
        screen.getByRole("button", { name: "Fechar navegação", hidden: true }),
      ).not.toHaveFocus();
      expect(document.body.style.overflow).toBe("hidden");
    });
    it("suppresses the restored trigger outline after pointer close until focus moves", async () => {
      shell();
      const trigger = screen.getByRole("button", { name: "Abrir navegação" });
      Object.defineProperty(trigger, "getClientRects", {
        configurable: true,
        value: () => [{ width: 1, height: 1 }],
      });
      const user = await openDrawer();
      await user.click(
        screen.getByRole("button", {
          name: "Fechar navegação",
          hidden: true,
        }),
      );
      await waitFor(() => expect(trigger).toHaveFocus());
      expect(trigger).toHaveAttribute("data-suppress-focus-ring");
      trigger.blur();
      expect(trigger).not.toHaveAttribute("data-suppress-focus-ring");
    });
    it("keeps the restored trigger outline after a keyboard close", async () => {
      shell();
      const trigger = screen.getByRole("button", { name: "Abrir navegação" });
      Object.defineProperty(trigger, "getClientRects", {
        configurable: true,
        value: () => [{ width: 1, height: 1 }],
      });
      await openDrawer();
      fireEvent.keyDown(drawer(), { key: "Escape" });
      fireEvent(
        drawer(),
        new Event("cancel", { cancelable: true, bubbles: true }),
      );
      await waitFor(() => expect(trigger).toHaveFocus());
      expect(trigger).not.toHaveAttribute("data-suppress-focus-ring");
    });
    it.each([
      [
        "its button",
        () =>
          fireEvent.click(
            screen.getByRole("button", {
              name: "Fechar navegação",
              hidden: true,
            }),
          ),
      ],
      [
        "Escape",
        () =>
          fireEvent(
            drawer(),
            new Event("cancel", { cancelable: true, bubbles: true }),
          ),
      ],
      ["the backdrop", () => fireEvent.click(drawer())],
      [
        "choosing an area",
        () =>
          fireEvent.click(
            within(drawer()).getByRole("link", {
              name: "Contas",
              hidden: true,
            }),
          ),
      ],
    ])("closes by %s", async (_, close) => {
      shell();
      await openDrawer();
      close();
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Abrir navegação" }),
        ).toHaveAttribute("aria-expanded", "false"),
      );
    });
  });

  describe("notifications", () => {
    it("has no bell where notifications do not apply", () => {
      shell();
      expect(screen.queryByRole("link", { name: /notifica/iu })).toBeNull();
    });
    it.each([
      [0, "Notificações, nenhuma não lida", null],
      [1, "Notificações, 1 não lida", "1"],
      [3, "Notificações, 3 não lidas", "3"],
      [150, "Notificações, 150 não lidas", "99+"],
    ])(
      "announces %i exactly, and caps only the badge",
      (count, name, badge) => {
        shell({ notifications: { href: "/app/notifications", count } });
        const link = screen.getByRole("link", { name });
        if (badge) expect(link).toHaveTextContent(badge);
        else expect(link).toHaveTextContent("");
      },
    );
    it("still leads to the center when the count could not be read", () => {
      shell({ notifications: { href: "/app/notifications", count: null } });
      const link = screen.getByRole("link", { name: "Notificações" });
      expect(link).toHaveAttribute("href", "/app/notifications");
      expect(link).toHaveTextContent("");
    });
  });

  describe("account menu", () => {
    const assign = vi.fn();
    beforeEach(() => {
      assign.mockReset();
      vi.stubGlobal("location", {
        origin: "http://vintilha.test",
        assign,
        protocol: "http:",
      });
    });
    const openMenu = async () => {
      const user = userEvent.setup();
      const trigger = screen
        .getAllByRole("button")
        .find((button) =>
          /conta/iu.test(button.getAttribute("aria-label") ?? ""),
        )!;
      await user.click(trigger);
      return user;
    };
    const logout = () => screen.getByRole("menuitem", { name: /sair/iu });
    it("is only for signed-in areas", () => {
      shell();
      expect(
        screen
          .getAllByRole("button")
          .some((button) =>
            /conta/iu.test(button.getAttribute("aria-label") ?? ""),
          ),
      ).toBe(false);
    });
    it("signs out and discards client state with a full navigation", async () => {
      const spy = stubFetch(jsonResponse({}));
      shell({ account: true });
      const user = await openMenu();
      await user.click(logout());
      await waitFor(() =>
        expect(assign).toHaveBeenCalledWith("http://vintilha.test/login"),
      );
      expect(spy.mock.calls[0]![0]).toBe("/api/auth/sign-out");
    });
    it("says so when signing out fails, keeping the session on screen", async () => {
      stubFetch(jsonResponse({}, 503));
      shell({ account: true });
      const user = await openMenu();
      await user.click(logout());
      await screen.findByRole("alert");
      expect(assign).not.toHaveBeenCalled();
    });
  });
});

describe("ThemeMenu", () => {
  const setup = (locale: "pt-BR" | "en" = "pt-BR") => {
    window.localStorage.clear();
    renderUi(
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <ThemeMenu />
      </ThemeProvider>,
      { locale },
    );
    return userEvent.setup();
  };
  it("offers system, light and dark, marking the current one", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Tema e contraste" }));
    const options = (name: string) =>
      within(screen.getByRole("group", { name }))
        .getAllByRole("menuitemradio")
        .map((item) => [item.textContent, item.getAttribute("aria-checked")]);
    expect(options("Tema")).toEqual([
      ["Sistema", "true"],
      ["Claro", "false"],
      ["Escuro", "false"],
    ]);
    expect(options("Contraste")).toEqual([
      ["Automático", "true"],
      ["Padrão", "false"],
      ["Maior", "false"],
    ]);
  });
  it.each([
    ["Claro", "light"],
    ["Escuro", "dark"],
  ])("applies and remembers %s", async (name, theme) => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Tema e contraste" }));
    await user.click(screen.getByRole("menuitemradio", { name }));
    await waitFor(() => expect(document.documentElement).toHaveClass(theme));
    expect(window.localStorage.getItem("theme")).toBe(theme);
    expect(screen.queryByRole("menuitemradio")).toBeNull();
  });
  it("is named in English too", () => {
    setup("en");
    expect(
      screen.getByRole("button", { name: "Theme and contrast" }),
    ).toBeInTheDocument();
  });
  it("is in the application's top bar", () => {
    shell();
    expect(
      within(screen.getByRole("banner")).getByRole("button", {
        name: "Tema e contraste",
      }),
    ).toBeInTheDocument();
  });
  it("is on the signed-out bar, beside the language", () => {
    renderUi(<LoginBar />);
    const bar = within(screen.getByRole("banner"));
    expect(
      bar.getByRole("button", { name: "Tema e contraste" }),
    ).toBeInTheDocument();
    expect(bar.getByRole("button", { name: /idioma/iu })).toBeInTheDocument();
  });
});

describe("PrivacyToggle", () => {
  it("reports its state", async () => {
    renderUi(<PrivacyToggle />);
    const toggle = screen.getByRole("button");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await userEvent.setup().click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });
  it("starts from the saved choice", () => {
    renderUi(<PrivacyToggle />, { hidden: true });
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Select", () => {
  const options = [
    { value: "", label: "Nenhuma" },
    { value: "a", label: "Opção A" },
    { value: "b", label: "Opção B", disabled: true },
  ];
  it("is named by its field and shows the selected option", () => {
    renderUi(
      <Field id="s" label="Categoria">
        <Select options={options} value="a" />
      </Field>,
    );
    expect(
      screen.getByRole("combobox", { name: "Categoria" }),
    ).toHaveTextContent("Opção A");
  });
  it("accepts an empty option as a real value", () => {
    renderUi(<Select aria-label="c" options={options} value="" />);
    expect(screen.getByRole("combobox")).toHaveTextContent("Nenhuma");
  });
  it("submits through a hidden field with the plain value", () => {
    const { container } = renderUi(
      <Select aria-label="c" name="category" options={options} value="a" />,
    );
    expect(container.querySelector('input[name="category"]')).toHaveValue("a");
  });
  it("cannot open with no options", () => {
    renderUi(<Select aria-label="c" options={[]} />);
    expect(screen.getByRole("combobox")).toBeDisabled();
  });
  it("cannot open when disabled", () => {
    renderUi(<Select aria-label="c" options={options} disabled />);
    expect(screen.getByRole("combobox")).toBeDisabled();
  });
  it("chooses from the keyboard and reports the value", async () => {
    const onValueChange = vi.fn();
    renderUi(
      <Select aria-label="c" options={options} onValueChange={onValueChange} />,
    );
    const user = userEvent.setup();
    screen.getByRole("combobox").focus();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("option", { name: "Opção A" }));
    expect(onValueChange).toHaveBeenCalledWith("a");
  });
  it("shows a disabled option as disabled", async () => {
    renderUi(<Select aria-label="c" options={options} />);
    const user = userEvent.setup();
    screen.getByRole("combobox").focus();
    await user.keyboard("{Enter}");
    expect(
      await screen.findByRole("option", { name: "Opção B" }),
    ).toHaveAttribute("aria-disabled", "true");
  });
});

describe("DateField", () => {
  const date = () => screen.getByRole("textbox", { name: "Data" });
  const setup = (props: object = {}, locale: "pt-BR" | "en" = "pt-BR") => {
    const onChange = vi.fn();
    renderUi(
      <Field id="d" label="Data">
        <DateField onChange={onChange} {...props} />
      </Field>,
      { locale },
    );
    return { onChange, user: userEvent.setup() };
  };
  it("gives the form ISO, whatever the display", async () => {
    const { onChange, user } = setup();
    await user.type(date(), "31102026");
    expect(date()).toHaveValue("31/10/2026");
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        target: expect.objectContaining({ value: "2026-10-31" }),
      }),
    );
  });
  it("uses the English order in English", async () => {
    const { onChange, user } = setup({}, "en");
    await user.type(date(), "10312026");
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        target: expect.objectContaining({ value: "2026-10-31" }),
      }),
    );
  });
  it("shows an existing value in the local format", () => {
    setup({ value: "2026-02-03" });
    expect(date()).toHaveValue("03/02/2026");
  });
  it.each(["31022026", "30022026", "31132026"])(
    "does not accept the impossible date %s",
    async (typed) => {
      const { onChange, user } = setup();
      await user.type(date(), typed);
      fireEvent.blur(date());
      const values = onChange.mock.calls.map(([event]) => event.target.value);
      expect(values.filter(Boolean)).toEqual([]);
    },
  );
  it("starts over when typing at the end of a complete date", async () => {
    const { user } = setup({ defaultValue: "2026-12-22" });
    await user.type(date(), "05102026");
    expect(date()).toHaveValue("05/10/2026");
  });
  it("replaces the digits ahead when typing inside a complete date", async () => {
    const { user } = setup({ defaultValue: "2026-12-22" });
    await user.type(date(), "15", {
      initialSelectionStart: 0,
      initialSelectionEnd: 0,
    });
    expect(date()).toHaveValue("15/12/2026");
    // "7" cannot open a month, so it takes the whole part.
    await user.type(date(), "7", {
      initialSelectionStart: 3,
      initialSelectionEnd: 3,
    });
    expect(date()).toHaveValue("15/07/2026");
  });
  it("flags a date before the minimum", async () => {
    const { user } = setup({ min: "2026-01-01" });
    await user.type(date(), "31122025");
    fireEvent.blur(date());
    await waitFor(() => expect(date()).toBeInvalid());
  });
});

describe("HelpPopover (D-42)", () => {
  it("is a labelled control that holds its text out of the layout", () => {
    renderUi(<HelpPopover label="Saldo">Explicação do saldo</HelpPopover>);
    const trigger = screen.getByRole("button", { name: "Ajuda sobre Saldo" });
    const panel = document.getElementById(
      trigger.getAttribute("aria-controls")!,
    )!;
    expect(panel).toHaveAttribute("popover", "auto");
    expect(panel).toHaveTextContent("Explicação do saldo");
    expect(trigger).toHaveAttribute("popovertarget", panel.id);
  });
  it("uses a generic label when it has no subject", () => {
    renderUi(<HelpPopover>Texto</HelpPopover>);
    expect(screen.getByRole("button", { name: "Ajuda" })).toBeInTheDocument();
  });
  it("closes back to its trigger", async () => {
    renderUi(<HelpPopover label="x">Texto</HelpPopover>);
    const trigger = screen.getByRole("button", { name: /ajuda sobre x/iu });
    const close = screen.getByRole("button", {
      name: /fechar/iu,
      hidden: true,
    });
    await userEvent.setup().click(close);
    expect(trigger).toHaveFocus();
  });
});
