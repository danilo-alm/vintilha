import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersistentWorkspaceShell } from "@/components/layout/persistent-workspace-shell";
import {
  MarkAllRead,
  NotificationCard,
  type NotificationView,
} from "@/modules/notifications/components/notification-list";
import { jsonResponse, navigation, renderUi, stubFetch } from "./render";

const item: NotificationView = {
  id: "notice-1",
  type: "due-soon",
  severity: "info",
  title: "Conta vence em breve",
  body: "Vencimento em 06/11/2026.",
  when: "5 de nov. de 2026, 10:00",
  href: "/app/planning/agenda",
  read: false,
};

function workspace(children: ReactNode) {
  return (
    <PersistentWorkspaceShell unread={3}>{children}</PersistentWorkspaceShell>
  );
}

describe("notification unread count", () => {
  it("updates the top bar after marking one notification as read", async () => {
    stubFetch(jsonResponse({ ok: true, unread: 2 }));
    renderUi(workspace(<NotificationCard item={item} />));

    const bell = screen.getByRole("link", {
      name: "Notificações, 3 não lidas",
    });
    await userEvent.setup().click(
      screen.getByRole("button", {
        name: "Marcar como lida: Conta vence em breve",
      }),
    );

    await waitFor(() =>
      expect(bell).toHaveAttribute("aria-label", "Notificações, 2 não lidas"),
    );
    expect(navigation.router.refresh).toHaveBeenCalledOnce();
  });

  it("updates the top bar after opening an unread notification", async () => {
    const fetch = stubFetch(jsonResponse({ ok: true, unread: 2 }));
    renderUi(workspace(<NotificationCard item={item} />));

    const bell = screen.getByRole("link", {
      name: "Notificações, 3 não lidas",
    });
    await userEvent
      .setup()
      .click(screen.getByRole("link", { name: /Conta vence em breve/u }));

    await waitFor(() =>
      expect(bell).toHaveAttribute("aria-label", "Notificações, 2 não lidas"),
    );
    expect(navigation.router.refresh).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(
      "/api/notifications/read",
      expect.objectContaining({
        method: "POST",
        keepalive: true,
        body: JSON.stringify({ ids: [item.id] }),
      }),
    );
  });

  it("updates the top bar after marking every notification as read", async () => {
    stubFetch(jsonResponse({ ok: true, unread: 0 }));
    renderUi(workspace(<MarkAllRead />));

    const bell = screen.getByRole("link", {
      name: "Notificações, 3 não lidas",
    });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Marcar todas como lidas" }));

    await waitFor(() =>
      expect(bell).toHaveAttribute(
        "aria-label",
        "Notificações, nenhuma não lida",
      ),
    );
    expect(navigation.router.refresh).toHaveBeenCalledOnce();
  });
});
