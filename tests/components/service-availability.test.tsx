import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";
import {
  ServiceAvailabilityProvider,
  type ServiceAvailability,
} from "@/lib/service-availability";
import { AccountsPageClient } from "@/modules/accounts/components/accounts-page-client";
import { AssistantConversation } from "@/modules/assistant/components/assistant-conversation";
import { jsonResponse, renderUi, serveEntities, stubFetch } from "./render";

const status = (on: boolean) => ({
  ai: on,
  "open-finance": on,
  "market-data": on,
});
const show = (value: ServiceAvailability, children = <p>conteúdo</p>) =>
  renderUi(
    <ServiceAvailabilityProvider value={value}>
      {children}
    </ServiceAvailabilityProvider>,
  );
const destinations = () =>
  screen
    .getAllByRole("link", { hidden: true })
    .map((link) => link.getAttribute("href"));

describe("optional services", () => {
  it.each([
    ["on", status(true), true],
    ["off", status(false), false],
    // Unknown is not off: the destination stays and its page explains the failure.
    ["unknown", null, true],
  ])("shows its destinations in the menu when %s", (_, value, shown) => {
    show(
      value,
      <PersistentWorkspaceShell unread={null}>
        conteúdo
      </PersistentWorkspaceShell>,
    );
    expect(destinations().includes("/app/assistant")).toBe(shown);
    expect(destinations().includes("/app/connections")).toBe(shown);
    expect(destinations()).toContain("/app/reports");
  });
  it.each([true, false])(
    "offers to connect a bank in Accounts only while it works: %s",
    async (on) => {
      serveEntities({});
      show(status(on), <AccountsPageClient />);
      await screen.findByText("Cadastre sua primeira conta");
      expect(
        screen.queryAllByRole("link", { name: "Conectar banco", hidden: true })
          .length > 0,
      ).toBe(on);
    },
  );
  it("explains an assistant that is off in plain words, with no field to fill", async () => {
    stubFetch(jsonResponse(status(false)));
    show(status(false), <AssistantConversation />);
    expect(
      await screen.findByRole("heading", {
        name: "O assistente ainda não está funcionando",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Abrir relatórios" }),
    ).toHaveAttribute("href", "/app/reports");
  });
  it("offers the question field once the service answers", async () => {
    stubFetch(jsonResponse(status(true)));
    show(status(true), <AssistantConversation />);
    expect(
      await screen.findByRole("textbox", { name: "Sua pergunta" }),
    ).toBeVisible();
  });
});
