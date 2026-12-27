import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  defaultPreferences,
  type NotificationPreferences,
} from "@/modules/notifications/domain/notifications";
import { PreferencesForm } from "@/modules/notifications/components/preferences-form";
import {
  jsonResponse,
  renderUi,
  sentBody,
  stubFetch,
  type Locale,
} from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const base = defaultPreferences("11111111-1111-4111-8111-111111111111");
const weekdays = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const show = (
  patch: Partial<NotificationPreferences> = {},
  locale: Locale = "pt-BR",
) =>
  renderUi(
    <PreferencesForm
      preferences={{ ...base, version: 4, ...patch }}
      today="2026-11-10"
      weekdays={weekdays}
    />,
    { locale },
  );
const group = (name: string) =>
  screen.getByText(name, { selector: "summary *" }).closest("details")!;
const save = () => screen.getByRole("button", { name: "Salvar preferências" });

it("starts with frequency and quiet time closed, each with its current value", () => {
  show();
  const frequency = group("Frequência");
  const quiet = group("Silêncio");
  expect(frequency).not.toHaveAttribute("open");
  expect(frequency.querySelector("summary")).toHaveTextContent("Imediata");
  expect(quiet).not.toHaveAttribute("open");
  expect(quiet.querySelector("summary")).toHaveTextContent("Desligado");
});

it("keeps the days in advance beside the due dates", () => {
  show();
  const row = screen
    .getByRole("checkbox", { name: "Vencimentos próximos" })
    .closest("li")!;
  expect(
    within(row).getByRole("textbox", { name: "Dias de antecedência" }),
  ).toHaveValue("5");
});

it("sums up different frequencies and everything that is silent", () => {
  show({
    types: { ...base.types, budget: { enabled: true, frequency: "weekly" } },
    quietStart: 22,
    quietEnd: 7,
    mutedUntil: "2027-01-01T02:59:59.000Z",
  });
  expect(group("Frequência").querySelector("summary")).toHaveTextContent(
    "Imediata em 7 de 8",
  );
  const quiet = group("Silêncio").querySelector("summary")!;
  expect(quiet).toHaveTextContent("22:00 às 07:00");
  expect(quiet).toHaveTextContent(/Tudo até 31 de dez/u);
});

it("sums up in English too", () => {
  show(
    {
      types: { ...base.types, budget: { enabled: true, frequency: "daily" } },
      quietStart: 22,
      quietEnd: 7,
    },
    "en",
  );
  expect(group("Frequency")).toHaveTextContent("Immediate for 7 of 8");
  expect(group("Quiet time")).toHaveTextContent("22:00 to 07:00");
});

it("sends the fields of the closed groups", async () => {
  const fetch = stubFetch(jsonResponse({ ok: true }));
  const types = {
    ...base.types,
    budget: { enabled: false, frequency: "daily" as const },
  };
  const mutedUntil = "2027-01-01T02:59:59.000Z";
  show({ types, quietStart: 22, quietEnd: 7, mutedUntil });
  await userEvent.setup().click(save());
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(sentBody(fetch)).toEqual({
    version: 4,
    types,
    digestHour: 8,
    digestWeekday: 1,
    quietStart: 22,
    quietEnd: 7,
    mutedUntil,
    dueSoonDays: 5,
  });
});

it("opens quiet time and focuses the wrong hours, every time it is saved closed", async () => {
  const fetch = stubFetch(jsonResponse({ ok: true }));
  show({ quietStart: 22 });
  const quiet = group("Silêncio");
  expect(quiet).toHaveTextContent("Horário a corrigir");
  const user = userEvent.setup();
  for (let attempt = 0; attempt < 2; attempt++) {
    quiet.removeAttribute("open");
    await user.click(save());
    expect(quiet).toHaveAttribute("open");
    await waitFor(() =>
      expect(
        screen.getByRole("combobox", { name: "Silêncio a partir de" }),
      ).toHaveFocus(),
    );
  }
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Escolha o início e o fim",
  );
  expect(fetch).not.toHaveBeenCalled();
});

it("opens quiet time for a day that cannot be read, instead of saving without it", async () => {
  const fetch = stubFetch(jsonResponse({ ok: true }));
  show();
  const user = userEvent.setup();
  const quiet = group("Silêncio");
  quiet.setAttribute("open", "");
  const day = screen.getByRole("textbox", { name: "Silenciar tudo até" });
  await user.type(day, "31/1");
  await user.tab();
  quiet.removeAttribute("open");
  await user.click(save());
  expect(quiet).toHaveAttribute("open");
  expect(day).toHaveFocus();
  expect(fetch).not.toHaveBeenCalled();
});

it("leaves behind a mute that is over", async () => {
  const fetch = stubFetch(jsonResponse({ ok: true }));
  show({ mutedUntil: "2026-11-02T02:59:59.000Z" });
  expect(group("Silêncio").querySelector("summary")).toHaveTextContent(
    "Desligado",
  );
  await userEvent.setup().click(save());
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(sentBody(fetch).mutedUntil).toBeNull();
});

it("focuses the days in advance when they are out of range", async () => {
  const fetch = stubFetch(jsonResponse({ ok: true }));
  show();
  const user = userEvent.setup();
  const days = screen.getByRole("textbox", { name: "Dias de antecedência" });
  await user.clear(days);
  await user.type(days, "31");
  await user.click(save());
  await waitFor(() => expect(days).toHaveFocus());
  expect(days).toHaveAccessibleDescription("De 1 a 30 dias.");
  expect(fetch).not.toHaveBeenCalled();
});
