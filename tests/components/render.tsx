import { useState, type ReactElement, type ReactNode } from "react";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { vi } from "vitest";
import { FinancialPrivacyProvider } from "@/components/financial/privacy-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EntityStore } from "@/lib/entity-store";
import { EntityStoreProvider } from "@/lib/private-query-client";
import { Toaster } from "@/components/ui/toaster";
import { dismissConfirmation } from "@/lib/notify";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";

export const navigation = {
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  },
  pathname: "/app",
  searchParams: new URLSearchParams(),
  reset() {
    for (const spy of Object.values(this.router)) spy.mockReset();
    this.pathname = "/app";
    this.searchParams = new URLSearchParams();
  },
};

export type Locale = "pt-BR" | "en";
/** The real catalogs, so a missing or misused key fails here instead of on the user's screen. */
export function Providers({
  children,
  locale = "pt-BR",
  hidden = false,
  queryClient,
  entityStore,
}: {
  children: ReactNode;
  locale?: Locale;
  hidden?: boolean;
  queryClient?: QueryClient;
  entityStore?: EntityStore;
}) {
  const [defaultEntityStore] = useState(() => new EntityStore());
  const [defaultQueryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "en" ? en : pt}
      timeZone="America/Sao_Paulo"
      onError={(error) => {
        throw error;
      }}
    >
      <FinancialPrivacyProvider initialHidden={hidden}>
        <QueryClientProvider client={queryClient ?? defaultQueryClient}>
          <EntityStoreProvider value={entityStore ?? defaultEntityStore}>
            {children}
          </EntityStoreProvider>
        </QueryClientProvider>
      </FinancialPrivacyProvider>
    </NextIntlClientProvider>
  );
}
export function renderUi(
  ui: ReactElement,
  options: {
    locale?: Locale;
    hidden?: boolean;
    queryClient?: QueryClient;
    entityStore?: EntityStore;
    /** Adds the region of the shell where every confirmation appears. */
    toaster?: boolean;
  } = {},
) {
  const { toaster, ...providers } = options;
  if (toaster) dismissConfirmation();
  return render(
    <Providers {...providers}>
      {ui}
      {toaster && <Toaster />}
    </Providers>,
  );
}
/** Answers each `fetch` in turn; the last answer repeats. */
export function stubFetch(...answers: (Response | Error)[]) {
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void input;
    void init;
    const answer = answers.length > 1 ? answers.shift()! : answers[0]!;
    if (answer instanceof Error) throw answer;
    return answer.clone();
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}
export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
export const sentBody = (spy: ReturnType<typeof stubFetch>, call = 0) =>
  JSON.parse(String(spy.mock.calls[call]![1]!.body));
/**
 * Serves `/api/sync/snapshot` from synthetic collections: each request gets the collections it
 * names (empty when absent). `failing` answers 503 while it returns true.
 */
export function serveEntities(
  collections: Record<string, unknown[]>,
  failing: () => boolean = () => false,
) {
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void init;
    if (failing()) return jsonResponse({ error: "unavailable" }, 503);
    const url = new URL(String(input), "http://vintilha.test");
    if (url.pathname !== "/api/sync/snapshot")
      return jsonResponse({ cursor: 1, hasMore: false, changes: [] });
    const names = url.searchParams.get("collections")!.split(",");
    return jsonResponse({
      cursor: 1,
      collections: Object.fromEntries(
        names.map((name) => [name, collections[name] ?? []]),
      ),
    });
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

/** A cached private read: report details are the reads still fetched online. */
export const cachedRead = (name: string) =>
  ["private", "reports", `synthetic-${name}`] as const;
