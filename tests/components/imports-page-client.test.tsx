import { expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import {
  ImportsPageClient,
  type ImportsPageClientProps,
} from "@/modules/imports/components/imports-page-client";
import { Providers, renderUi } from "./render";

const batch = {
  id: "synthetic-batch-1",
  fileName: "extrato-sintetico.csv",
  format: "csv",
  recordedAt: "2026-11-01T12:00:00.000Z",
  counts: { imported: 2, duplicate: 1, skipped: 0, rejected: 0 },
  target: { type: "account", id: "synthetic-account-1" },
} as NonNullable<ImportsPageClientProps["batches"]>[number];

const data = {
  batches: [batch],
  accounts: [
    {
      id: "synthetic-account-1",
      nickname: "Conta sintética",
      institutionId: null,
    },
  ],
  cards: [],
  loading: false,
  error: false,
  onRetry: vi.fn(),
} satisfies ImportsPageClientProps;

it.each([
  ["pt-BR", "Importar e exportar", "Importações", "Nova importação"],
  ["en", "Import and export", "Imports", "New import"],
] as const)(
  "shows the authorized import list and destination in %s",
  (locale, title, listTitle, newImport) => {
    renderUi(<ImportsPageClient {...data} />, { locale });

    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    const list = screen.getByRole("region", { name: listTitle });
    expect(
      within(list).getByRole("link", { name: /extrato-sintetico\.csv/u }),
    ).toHaveAttribute("href", "/app/imports/synthetic-batch-1");
    expect(list).toHaveTextContent("Conta sintética");
    expect(screen.getByRole("link", { name: newImport })).toHaveAttribute(
      "href",
      "/app/imports/new",
    );
  },
);

it("shows the loading skeleton while any source is missing", () => {
  renderUi(<ImportsPageClient {...data} cards={undefined} loading={true} />);

  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  expect(screen.queryByText("extrato-sintetico.csv")).not.toBeInTheDocument();
});

it("shows the empty state and next step after all sources load", () => {
  renderUi(<ImportsPageClient {...data} batches={[]} />, { locale: "en" });

  expect(screen.getByText("Your imports appear here")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "New import" })).toHaveAttribute(
    "href",
    "/app/imports/new",
  );
});

it("hides previously cached private data after a query fails and retries", () => {
  const onRetry = vi.fn();
  const view = renderUi(<ImportsPageClient {...data} onRetry={onRetry} />);
  expect(screen.getByText("extrato-sintetico.csv")).toBeInTheDocument();

  view.rerender(
    <Providers>
      <ImportsPageClient {...data} error onRetry={onRetry} />
    </Providers>,
  );

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Tente novamente ou entre novamente se sua sessão expirou.",
  );
  expect(screen.queryByText("extrato-sintetico.csv")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(onRetry).toHaveBeenCalledOnce();
});

it("uses the neutral destination when a former account is absent", () => {
  renderUi(<ImportsPageClient {...data} accounts={[]} />, { locale: "en" });

  expect(screen.getByText(/Destination not found/u)).toBeInTheDocument();
});
