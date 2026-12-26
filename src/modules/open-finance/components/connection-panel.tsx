"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CollectionCard } from "@/components/ui/collection-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Panel, Section } from "@/components/ui/panel";
import { Select } from "@/components/ui/select";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { confirmWrite } from "@/lib/confirmed-write";
import { EmptyState } from "@/components/ui/empty-state";
import { ConnectionsIcon } from "@/components/icons";

const products = ["accounts", "cards", "investments"] as const;
type Product = (typeof products)[number];
export interface ImportResult {
  created: number;
  associated: number;
  updated: number;
  duplicates: number;
  review: number;
  failed: number;
  failedNames?: string[];
  partial: boolean;
}
interface Connection {
  id: string;
  institutionName: string;
  status: string;
  products: Product[];
  confirmedAt: string | null;
  lastConsultedAt: string | null;
  lastResult: ImportResult | null;
  partial?: boolean;
  awaitingResources?: boolean;
  revokePending?: boolean;
}
export interface ConnectionsView {
  configured: boolean;
  mode: "sandbox" | "production";
  /** `linked`: the banks were authorized at the provider, so no CPF or bank screen is involved. */
  linkage: "consent" | "linked";
  institutions: {
    id: string;
    name: string;
    type: string;
    products: Product[];
    organizationName?: string | null;
    parentOrganizationName?: string | null;
  }[];
  connections: Connection[];
}
export interface ImportPreview {
  id: string;
  revision: string;
  queriedAt: string;
  status: string;
  warnings: string[];
  issues?: {
    resourceId: string;
    externalId: string;
    date: string;
    description: string;
    reason:
      | "missing-fields"
      | "possible-duplicate"
      | "manual-conflict"
      | "unsupported-movement";
  }[];
  resources: {
    externalId: string;
    kind: "account" | "card" | "investment";
    name: string;
    currency: string;
    balance: string | null;
    /** The record it was linked to before; null when it is new here. */
    localId?: string | null;
    /** Records the person already keeps by hand that may be this same one. */
    candidates?: { id: string; nickname: string }[];
    /** Closing and due days the bank reports for a card. */
    terms?: { closingDay: number; dueDay: number } | null;
    /** Positions behind the single investments choice. */
    count?: number;
  }[];
}
type Resource = ImportPreview["resources"][number];
const importable = (preview: ImportPreview) =>
  preview.resources.filter((resource) => resource.currency === "BRL");
/** What only the person knows: everything else comes in without a question. */
const mayBeKnown = (resource: Resource) =>
  !resource.localId && !!resource.candidates?.length;
const lacksDays = (resource: Resource) =>
  resource.kind === "card" && !resource.localId && !resource.terms;
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase();
const termsUrl =
  "https://drive.google.com/file/d/11H_jnnBRYSJcAgh9sgUCjPhXH2-7FoNj/view";
const privacyUrl =
  "https://www.celcoin.com.br/wp-content/uploads/2026/07/2026_V6.0_NORMA_DE_PRIVACIDADE_EXTERNA.pdf";
const complianceUrl = "https://www.celcoin.com.br/compliance-e-regulatorio/";

async function request<T>(
  path: string,
  body: unknown,
  queryClient: ReturnType<typeof useQueryClient>,
): Promise<T> {
  const url = `/api/open-finance${path}`;
  const method = body === undefined ? "GET" : "POST";
  const response = await fetch(url, {
    method,
    cache: "no-store",
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(response.status === 409 ? "conflict" : "request");
  const result = (await response.json()) as T;
  if (method !== "GET")
    await confirmWrite(
      queryClient,
      (result as { sync?: Parameters<typeof confirmWrite>[1] }).sync,
    );
  return result;
}

/** Same tab: the bank link is single use and expires in about a minute, so nothing may block it. */
const openBank = (url: string) => window.location.assign(url);

export function ConnectionPanel({
  selectedId,
  navigate = openBank,
}: {
  selectedId?: string;
  navigate?: (url: string) => void;
}) {
  const t = useTranslations("OpenFinance");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [view, setView] = useState<ConnectionsView | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [search, setSearch] = useState("");
  const [institutionId, setInstitutionId] = useState("");
  const [requested, setRequested] = useState<Product[]>([...products]);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewConsent, setPreviewConsent] = useState("");
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [cardTerms, setCardTerms] = useState<
    Record<string, { closingDay: string; dueDay: string }>
  >({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  useEffect(() => {
    if (preview) heading.current?.focus();
  }, [preview]);
  const requestWithCache = useCallback(
    <T,>(path: string, body?: unknown) => request<T>(path, body, queryClient),
    [queryClient],
  );
  const reload = useCallback(async () => {
    setView(await requestWithCache<ConnectionsView>(""));
  }, [requestWithCache]);
  useEffect(() => {
    let active = true;
    requestWithCache<ConnectionsView>("")
      .then((data) => {
        if (active) setView(data);
      })
      .catch(() => {
        if (active) setError(t("loadError"));
      });
    return () => {
      active = false;
    };
  }, [requestWithCache, t]);

  async function run(
    operation: () => Promise<void>,
    conflict: "conflict" | "createConflict" = "conflict",
  ) {
    if (lock.current) return false;
    lock.current = true;
    setWorking(true);
    setError("");
    setMessage("");
    try {
      await operation();
      return true;
    } catch (failure) {
      setMessage("");
      setError(
        t(
          failure instanceof Error && failure.message === "conflict"
            ? conflict
            : "requestError",
        ),
      );
      return false;
    } finally {
      lock.current = false;
      setWorking(false);
    }
  }
  const date = (value: string | null) =>
    value && Number.isFinite(Date.parse(value))
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeZone: "America/Sao_Paulo",
        }).format(new Date(value.length === 10 ? `${value}T12:00:00Z` : value))
      : t("dateUnknown");
  const dateTime = (value: string | null) =>
    value && Number.isFinite(Date.parse(value))
      ? value.length === 10
        ? date(value)
        : new Intl.DateTimeFormat(locale, {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "America/Sao_Paulo",
          }).format(new Date(value))
      : t("dateUnknown");
  const connectionState = (status: string) => {
    const key = (
      {
        authorised: "authorised",
        authorized: "authorised",
        active: "authorised",
        pending: "pending",
        awaiting: "pending",
        revoked: "revoked",
        expired: "expired",
        rejected: "rejected",
        partial: "partial",
        "revocation-pending": "revocationPending",
      } as Record<
        string,
        | "authorised"
        | "pending"
        | "revoked"
        | "expired"
        | "rejected"
        | "partial"
        | "revocationPending"
      >
    )[status.toLowerCase()];
    return key ? t(key) : t("checking");
  };
  const institution = view?.institutions.find(
    (item) => item.id === institutionId,
  );
  const available = (institution?.products ?? products) as readonly Product[];
  const filtered = (view?.institutions ?? []).filter(
    (item) =>
      item.type.toUpperCase() !== "BUSINESS" &&
      normalize(
        [item.name, item.organizationName, item.parentOrganizationName]
          .filter(Boolean)
          .join(" "),
      ).includes(normalize(search)),
  );
  const linked = view?.linkage === "linked";
  const real = view?.mode === "production";
  const current = view?.connections.find(
    (item) => item.id === (selectedId ?? previewConsent),
  );
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const cpf = String(data.get("cpf") ?? "").replace(/\D/gu, "");
    form.reset();
    await run(async () => {
      const created = await requestWithCache<{
        id: string;
        status: string;
        authorizationUrl?: string | null;
      }>("", {
        institutionId,
        products: requested.filter((product) => available.includes(product)),
        ...(linked ? {} : { cpf }),
        acceptedTerms: true,
      });
      if (created.authorizationUrl) {
        setMessage(t("openingBank"));
        navigate(created.authorizationUrl);
        return;
      }
      setPreviewConsent(created.id);
      await reload();
      if (created.status === "authorised") await bring(created.id);
    }, "createConflict");
  }
  const chosen = (resource: Resource) =>
    selections[resource.externalId] ?? resource.localId ?? "create";
  async function send(id: string, next: ImportPreview) {
    const imported = await requestWithCache<ImportResult>(
      `/${encodeURIComponent(id)}/confirm`,
      {
        revision: next.revision,
        selections: importable(next).map((resource) => {
          const local = chosen(resource);
          const create = local === "create";
          const days = cardTerms[resource.externalId];
          return {
            externalId: resource.externalId,
            localId: create ? null : local,
            create,
            ...(create && lacksDays(resource)
              ? {
                  closingDay: Number(days?.closingDay),
                  dueDay: Number(days?.dueDay),
                }
              : {}),
          };
        }),
      },
    );
    setResult(imported);
    setPreview(null);
    await reload();
    // A failure is told by the summary, by name.
    setMessage(imported.failed ? "" : t("imported"));
  }
  /** Brings everything the bank has; stops only for what nobody else can answer. */
  async function bring(id: string) {
    setMessage(t("importing"));
    setPreview(null);
    setResult(null);
    const next = await requestWithCache<ImportPreview>(
      `/${encodeURIComponent(id)}/preview`,
      {},
    );
    setPreviewConsent(id);
    const resources = importable(next);
    if (!resources.length) {
      await reload();
      setMessage(t("awaitingResources"));
    } else if (resources.some((item) => mayBeKnown(item) || lacksDays(item))) {
      setSelections({});
      setCardTerms({});
      setView(
        (before) =>
          before && {
            ...before,
            connections: before.connections.map((connection) =>
              connection.id === id
                ? {
                    ...connection,
                    lastConsultedAt: next.queriedAt,
                    status: next.status,
                  }
                : connection,
            ),
          },
      );
      setPreview(next);
      setMessage("");
    } else await send(id, next);
  }
  return (
    <div className="space-y-5">
      {view?.configured && view.mode === "sandbox" && (
        <Notice role="note">{t("sandbox")}</Notice>
      )}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      {message && <Notice>{message}</Notice>}
      {working && (
        <p
          role="status"
          aria-busy="true"
          className="flex items-center gap-2 text-sm"
        >
          <Loader2
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          {t("working")}
        </p>
      )}
      {!view && !error && (
        <p role="status" aria-busy="true">
          {t("loading")}
        </p>
      )}
      {view && !view.configured && (
        <EmptyState
          icon={ConnectionsIcon}
          title={t("notConfiguredTitle")}
          description={t("notConfigured")}
          action={
            <>
              <Button asChild>
                <Link href="/app/imports/new">{t("importInstead")}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/app/accounts">{t("backToAccounts")}</Link>
              </Button>
            </>
          }
        />
      )}
      {view?.configured && (
        <>
          <details
            open={view.connections.length === 0}
            className="rounded-xl border border-outline bg-card"
          >
            <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              {t(linked ? "linkedNew" : "newConsent")}
            </summary>
            <div className="px-4 pb-4">
              <form onSubmit={create} className="space-y-4">
                <p className="max-w-prose text-sm leading-6">
                  {linked
                    ? t("linkedIntro")
                    : t.rich("terms", {
                        terms: (chunks) => (
                          <a
                            className="font-medium text-primary underline"
                            href={termsUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {chunks}
                          </a>
                        ),
                        privacy: (chunks) => (
                          <a
                            className="font-medium text-primary underline"
                            href={privacyUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {chunks}
                          </a>
                        ),
                        compliance: (chunks) => (
                          <a
                            className="font-medium text-primary underline"
                            href={complianceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {chunks}
                          </a>
                        ),
                      })}
                </p>
                <fieldset
                  disabled={working}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  {!linked && (
                    <Field label={t("institutionSearch")}>
                      <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        autoComplete="off"
                      />
                    </Field>
                  )}
                  <Field
                    label={t(linked ? "linkedInstitution" : "institution")}
                    hint={linked ? undefined : t("institutionHint")}
                  >
                    <Select
                      value={institutionId}
                      onValueChange={setInstitutionId}
                      options={[
                        { value: "", label: t("chooseInstitution") },
                        ...filtered.map((item) => ({
                          value: item.id,
                          label: item.name,
                        })),
                      ]}
                    />
                  </Field>
                  {!linked && (
                    <Field
                      label={t(real ? "cpfReal" : "cpf")}
                      hint={t("cpfHint")}
                    >
                      <Input
                        name="cpf"
                        required
                        pattern="[0-9]{11}"
                        maxLength={11}
                        inputMode="numeric"
                        autoComplete="off"
                      />
                    </Field>
                  )}
                  {!linked && (
                    <fieldset className="min-w-0">
                      <FieldLegend>{t("products")}</FieldLegend>
                      {products
                        .filter((product) => available.includes(product))
                        .map((product) => (
                          <Checkbox
                            key={product}
                            label={t(product)}
                            description={t(`${product}Description`)}
                            checked={requested.includes(product)}
                            onChange={(event) =>
                              setRequested((before) =>
                                event.target.checked
                                  ? [...before, product]
                                  : before.filter((item) => item !== product),
                              )
                            }
                          />
                        ))}
                    </fieldset>
                  )}
                </fieldset>
                {!linked && (
                  <div className="space-y-2 text-sm leading-6">
                    <p>{t("purpose")}</p>
                    <p>{t("duration")}</p>
                    <p>{t("newResources")}</p>
                    <p>{t(real ? "authoriseNoticeReal" : "authoriseNotice")}</p>
                  </div>
                )}
                <Checkbox
                  name="acceptedTerms"
                  required
                  disabled={working}
                  label={t(linked ? "linkedAccept" : "accept")}
                />
                <Button
                  type="submit"
                  disabled={
                    working ||
                    !institutionId ||
                    !requested.some((product) => available.includes(product))
                  }
                >
                  {t("continue")}
                </Button>
              </form>
            </div>
          </details>
          <Section title={t(linked ? "linkedConnections" : "connections")}>
            {view.connections.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t(linked ? "linkedEmpty" : "empty")}
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {view.connections.map((connection) => (
                  <CollectionCard
                    key={connection.id}
                    id={`consent-card-${connection.id}`}
                    href={`/app/connections?consent=${encodeURIComponent(connection.id)}`}
                    title={connection.institutionName}
                    subtitle={connection.products
                      .map((product) => t(product))
                      .join(" · ")}
                    badges={
                      <span className="rounded bg-subtle px-1.5 text-xs">
                        {connectionState(
                          connection.revokePending
                            ? "revocation-pending"
                            : connection.partial
                              ? "partial"
                              : connection.status,
                        )}
                      </span>
                    }
                    primary={
                      <p className="text-sm">
                        {connection.confirmedAt
                          ? t("importConfirmed")
                          : t("awaitingPreview")}
                      </p>
                    }
                    footer={t("lastConsulted", {
                      date: dateTime(connection.lastConsultedAt),
                    })}
                  />
                ))}
              </div>
            )}
          </Section>
          {(current || previewConsent) && (
            <Panel
              title={
                <span className="[overflow-wrap:anywhere]">
                  {current?.institutionName ?? t("consentDetail")}
                </span>
              }
            >
              <div className="space-y-3 text-sm leading-6">
                {!linked && (
                  <>
                    <p>{t("duration")}</p>
                    <p>{t("purpose")}</p>
                  </>
                )}
                {current && (
                  <p>
                    {current.products.map((product) => t(product)).join(" · ")}{" "}
                    ·{" "}
                    {connectionState(
                      current.revokePending
                        ? "revocation-pending"
                        : current.partial
                          ? "partial"
                          : current.status,
                    )}
                  </p>
                )}
                <p>{t("localQuery")}</p>
                {current?.status === "pending" && (
                  <Notice>
                    {t(
                      linked
                        ? "linkedAction"
                        : real
                          ? "pendingNoticeReal"
                          : "pendingNotice",
                    )}
                  </Notice>
                )}
                {linked && current?.status === "expired" && (
                  <Notice tone="warning">{t("linkedAction")}</Notice>
                )}
                {current?.revokePending && (
                  <Notice tone="warning">{t("revocationPendingNotice")}</Notice>
                )}
                {current?.awaitingResources && (
                  <Notice>{t("awaitingResources")}</Notice>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    disabled={working}
                    onClick={() =>
                      void run(async () => {
                        await requestWithCache(
                          `/${encodeURIComponent(current?.id ?? previewConsent)}/refresh`,
                          {},
                        );
                        await reload();
                        setMessage(t("statusRefreshed"));
                      })
                    }
                  >
                    {t("refreshStatus")}
                  </Button>
                  {!current?.confirmedAt && (
                    <Button
                      disabled={
                        working ||
                        (current &&
                          current.status.toLowerCase() !== "authorised" &&
                          current.status.toLowerCase() !== "active") ||
                        current?.revokePending
                      }
                      onClick={() =>
                        void run(() => bring(current?.id ?? previewConsent))
                      }
                    >
                      {t("importAll")}
                    </Button>
                  )}
                  {current?.confirmedAt && (
                    <Button
                      disabled={
                        working ||
                        current.status.toLowerCase() !== "authorised" ||
                        current.revokePending
                      }
                      onClick={() =>
                        void run(async () => {
                          setResult(
                            await requestWithCache<ImportResult>(
                              `/${encodeURIComponent(current.id)}/sync`,
                              {},
                            ),
                          );
                          await reload();
                        })
                      }
                    >
                      {t("sync")}
                    </Button>
                  )}
                  <ConfirmDialog
                    title={t(linked ? "linkedRevoke" : "revoke")}
                    description={t(
                      linked ? "linkedRevokeNotice" : "revokeNotice",
                    )}
                    triggerLabel={t(linked ? "linkedRevoke" : "revoke")}
                    confirmLabel={t(
                      linked ? "linkedConfirmRevoke" : "confirmRevoke",
                    )}
                    variant="danger"
                    triggerDisabled={working || current?.status === "revoked"}
                    onConfirm={async () =>
                      run(async () => {
                        try {
                          await requestWithCache(
                            `/${encodeURIComponent(current?.id ?? previewConsent)}/revoke`,
                            {},
                          );
                        } catch (failure) {
                          await reload();
                          throw failure;
                        }
                        await reload();
                        setPreview(null);
                        setMessage(
                          t(linked ? "linkedRevoked" : "revokedMessage"),
                        );
                      })
                    }
                  />
                </div>
              </div>
            </Panel>
          )}
          {preview && (
            <section
              aria-labelledby="import-preview-title"
              className="space-y-3"
            >
              <h2
                id="import-preview-title"
                ref={heading}
                tabIndex={-1}
                className="text-base font-semibold outline-none"
              >
                {t("previewTitle")}
              </h2>
              <div className="rounded-xl border border-outline bg-card p-4">
                <ul className="divide-y divide-divider">
                  {importable(preview)
                    .filter((item) => mayBeKnown(item) || lacksDays(item))
                    .map((resource) => {
                      const name =
                        resource.kind === "investment"
                          ? t("investmentsGroup", {
                              count: resource.count ?? 1,
                            })
                          : resource.name;
                      return (
                        <li
                          key={resource.externalId}
                          aria-label={name}
                          className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium [overflow-wrap:anywhere]">
                              {name}
                            </p>
                            <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
                              <span>{t(resource.kind)}</span>
                              <MoneyValue
                                value={resource.balance}
                                currency={resource.currency}
                              />
                            </p>
                          </div>
                          <div className="min-w-0 space-y-3">
                            {mayBeKnown(resource) && (
                              <Field label={t("alreadyHere")}>
                                <Select
                                  disabled={working}
                                  value={chosen(resource)}
                                  onValueChange={(value) =>
                                    setSelections((before) => ({
                                      ...before,
                                      [resource.externalId]: value,
                                    }))
                                  }
                                  options={[
                                    { value: "create", label: t("isNew") },
                                    ...resource
                                      .candidates!.filter(({ id }) =>
                                        preview.resources.every(
                                          (other) =>
                                            other === resource ||
                                            chosen(other) !== id,
                                        ),
                                      )
                                      .map(({ id, nickname }) => ({
                                        value: id,
                                        label: nickname,
                                      })),
                                  ]}
                                />
                              </Field>
                            )}
                            {lacksDays(resource) &&
                              chosen(resource) === "create" && (
                                <div className="grid grid-cols-2 gap-3">
                                  {(["closingDay", "dueDay"] as const).map(
                                    (field) => (
                                      <Field key={field} label={t(field)}>
                                        <Input
                                          type="number"
                                          min={1}
                                          max={31}
                                          step={1}
                                          required
                                          disabled={working}
                                          value={
                                            cardTerms[resource.externalId]?.[
                                              field
                                            ] ?? ""
                                          }
                                          onChange={(event) =>
                                            setCardTerms((before) => ({
                                              ...before,
                                              [resource.externalId]: {
                                                closingDay: "",
                                                dueDay: "",
                                                ...before[resource.externalId],
                                                [field]: event.target.value,
                                              },
                                            }))
                                          }
                                        />
                                      </Field>
                                    ),
                                  )}
                                </div>
                              )}
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </div>
              {!!preview.issues?.length && (
                <Panel title={t("issuesTitle")} heading="h3">
                  <p className="mb-2 text-sm text-muted-foreground">
                    {t("issuesNotice")}
                  </p>
                  <ul className="divide-y divide-divider">
                    {preview.issues.map((issue, index) => (
                      <li
                        key={`${issue.resourceId}:${issue.externalId}:${index}`}
                        className="space-y-1 py-2 first:pt-0 last:pb-0"
                      >
                        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          {preview.resources.find(
                            (resource) =>
                              resource.externalId === issue.resourceId,
                          )?.name ?? t("issueResource")}{" "}
                          · {date(issue.date)}
                        </p>
                        <p className="text-sm font-medium [overflow-wrap:anywhere]">
                          {issue.description || t("issueDescription")}
                        </p>
                        <p className="text-xs leading-5">
                          {t(
                            (
                              {
                                "missing-fields": "issueMissing",
                                "possible-duplicate": "issueDuplicate",
                                "manual-conflict": "issueConflict",
                                "unsupported-movement": "issueUnsupported",
                              } as const
                            )[issue.reason],
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={
                    working ||
                    importable(preview).some(
                      (resource) =>
                        lacksDays(resource) &&
                        chosen(resource) === "create" &&
                        (["closingDay", "dueDay"] as const).some(
                          (field) =>
                            !/^(?:[1-9]|[12][0-9]|3[01])$/.test(
                              cardTerms[resource.externalId]?.[field] ?? "",
                            ),
                        ),
                    )
                  }
                  onClick={() => void run(() => send(previewConsent, preview))}
                >
                  {t("importAll")}
                </Button>
                <Button
                  variant="outline"
                  disabled={working}
                  onClick={() => {
                    setPreview(null);
                    setMessage(t("cancelled"));
                  }}
                >
                  {t("cancelPreview")}
                </Button>
              </div>
            </section>
          )}
          {(result ?? current?.lastResult) && (
            <ImportSummary result={(result ?? current?.lastResult)!} />
          )}
        </>
      )}
    </div>
  );
}

export function ImportSummary({ result }: { result: ImportResult }) {
  const t = useTranslations("OpenFinance");
  const locale = useLocale();
  const fields = [
    "created",
    "associated",
    "updated",
    "duplicates",
    "review",
    "failed",
  ] as const;
  return (
    <Panel title={t("resultTitle")}>
      <div className="space-y-3">
        {result.failed > 0 && (
          <Notice tone="danger" role="alert">
            {result.failedNames?.length
              ? t("failedNotice", {
                  names: new Intl.ListFormat(locale).format(result.failedNames),
                })
              : t("failedNoticeUnnamed")}
          </Notice>
        )}
        {result.partial && (!result.failed || result.review > 0) && (
          <Notice tone="warning">{t("partialNotice")}</Notice>
        )}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fields.map((field) => (
            <div key={field}>
              <dt className="text-xs text-muted-foreground">{t(field)}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                {result[field]}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">{t("resultNotice")}</p>
      </div>
    </Panel>
  );
}
