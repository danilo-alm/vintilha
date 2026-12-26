import { describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";
import {
  ServiceAvailabilityProvider,
  type ServiceAvailability,
} from "@/lib/service-availability";
import { AccountsPageClient } from "@/modules/accounts/components/accounts-page-client";
import { renderUi, serveEntities } from "./render";

const status = (on: boolean) => ({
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
    expect(destinations().includes("/app/connections")).toBe(shown);
    expect(destinations()).toContain("/app/reports");
  });
  it.each([true, false])(
    "offers to connect a bank in Accounts only while it works: %s",
    async (on) => {
      serveEntities({});
      show(status(on), <AccountsPageClient />);
      await screen.findByText("Cadastre sua primeira conta");
      fireEvent.click(
        screen.getByRole("button", { name: "Mais opções de contas" }),
      );
      expect(
        screen.queryAllByRole("menuitem", { name: "Conectar banco" }).length >
          0,
      ).toBe(on);
    },
  );
});
