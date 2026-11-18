import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { NotificationsPageClient } from "@/modules/notifications/components/notifications-page-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { Providers, renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const notification = (id: string, count: number, readAt: string | null) => ({
  id,
  version: 1,
  key: `review-${id}`,
  type: "review-pending",
  signature: `signature-${id}`,
  severity: "info",
  params: { count },
  href: "/app/review",
  firstSeenAt: "2026-11-09T10:00:00.000Z",
  lastSeenAt: "2026-11-09T10:00:00.000Z",
  surfaceAt: "2026-11-09T10:00:00.000Z",
  occurrences: 1,
  readAt,
  resolvedAt: null,
});
const collections = {
  "notifications.notifications": [
    notification("n1", 3, null),
    notification("n2", 7, "2026-11-09T12:00:00.000Z"),
  ],
};

it("shows unread and read alerts from the synced entities and filters them locally", async () => {
  const fetch = serveEntities(collections);
  const entityStore = new EntityStore();
  const view = renderUi(<NotificationsPageClient skeleton={skeleton} />, {
    entityStore,
    locale: "en",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: en.Notifications.unread }),
    ).toBeVisible(),
  );
  expect(
    screen.getByRole("heading", { name: en.Notifications.read }),
  ).toBeVisible();
  const reads = fetch.mock.calls.length;
  view.rerender(
    <Providers entityStore={entityStore} locale="en">
      <NotificationsPageClient filter="unread" skeleton={skeleton} />
    </Providers>,
  );
  expect(
    screen.queryByRole("heading", { name: en.Notifications.read }),
  ).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("says there is nothing to see when no alert is visible", async () => {
  serveEntities({});
  renderUi(<NotificationsPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByText(en.Notifications.empty)).toBeVisible(),
  );
});

it("retries a failed read", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<NotificationsPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.Notifications.loadError,
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.Notifications.retry }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: en.Notifications.unread }),
    ).toBeVisible(),
  );
});
