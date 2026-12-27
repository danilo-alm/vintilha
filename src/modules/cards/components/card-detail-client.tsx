"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  ChevronDown,
  Ellipsis,
  PencilLine,
  SearchX,
  Upload,
} from "lucide-react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { CardsIcon, CategoriesIcon, InvoiceIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown, MenuItem, MenuLink } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { useCardDetail } from "@/lib/entity-selectors";
import { useDayMonth, useRecordDay } from "@/lib/use-day-month";
import { filterChip } from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";
import { Modal } from "@/modules/transactions/components/modal";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import {
  categoriesInOrder,
  parentsOf,
  subtree,
} from "@/modules/transactions/domain/categories";
import { cardCategoryHref } from "../presentation/category-href";
import { chargesInCategory, refundablePurchases } from "../read-models/cards";
import {
  categoryLines,
  invoicePage,
  searchCard,
} from "../read-models/invoice-page";
import { CardArchiveButton } from "./card-archive-button";
import { CardDetailSkeleton } from "./card-detail-skeleton";
import { CardForm } from "./card-form";
import { useCardPlace } from "./card-place";
import { ChargeForm } from "./charge-form";
import { InstallmentGroups } from "./installment-groups";
import { InvoiceAnchor } from "./invoice-anchor";
import { InstallmentLines, PurchaseLines } from "./invoice-lines";
import { ObligationList } from "./obligation-list";

/** A part of the statement: its own card, or half of a shared one where the tabs choose it. */
function InvoicePart({
  shared,
  away = false,
  title,
  note,
  filter,
  value,
  children,
}: {
  shared: boolean;
  /** The other tab is the one open, on a phone. */
  away?: boolean;
  title: string;
  note?: ReactNode;
  filter?: ReactNode;
  value?: string;
  children: ReactNode;
}) {
  const id = useId();
  const tabbed = shared && value !== undefined;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "min-w-0",
        shared
          ? "lg:rounded-xl lg:border lg:border-outline lg:bg-card lg:px-6 lg:py-4.5"
          : "rounded-xl border border-outline bg-card px-4 py-4 sm:px-6 sm:py-4.5",
        tabbed && away && "max-lg:hidden",
      )}
    >
      <div
        className={cn(
          "mb-1 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1",
          // With its name and total on the tab, nothing is left to show here.
          tabbed && !note && !filter && "max-lg:sr-only",
        )}
      >
        <div className="min-w-0 flex-1 basis-40">
          <h2
            id={id}
            className={cn(
              "text-[17px] leading-[1.35rem] font-semibold",
              tabbed && "max-lg:sr-only",
            )}
          >
            {title}
          </h2>
          {note && (
            <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
              {note}
            </p>
          )}
        </div>
        {filter}
        {value !== undefined && (
          <p
            className={cn(
              "text-lg leading-7 font-semibold",
              tabbed && "max-lg:hidden",
            )}
          >
            <MoneyValue value={value} tone="auto" />
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

export function CardDetailClient({ id }: { id: string }) {
  const query = useCardDetail(id);
  const router = useRouter();
  const search = useSearchParams();
  const asked = search.get("invoice") ?? undefined;
  const chosen = search.get("category") ?? "";
  const [editing, setEditing] = useState(false);
  const [part, setPart] = useState("purchases");
  const [typed, setTyped] = useState(search.get("q") ?? "");
  const [scopeAsked, setScopeAsked] = useState(search.get("in"));
  // Kept in the address, so that Back from a purchase finds the search as it was.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const before = params.toString();
    if (typed.trim()) params.set("q", typed);
    else params.delete("q");
    if (typed.trim() && scopeAsked) params.set("in", scopeAsked);
    else params.delete("in");
    const after = params.toString();
    if (after !== before)
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${after && `?${after}`}`,
      );
  }, [typed, scopeAsked, asked, chosen]);
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  const day = useDayMonth();
  const recordDay = useRecordDay();
  const placeOf = useCardPlace();
  const back = { href: "/app/cards", label: t("title") };
  if (query.error)
    return (
      <>
        <PageHeader back={back} title={t("title")} />
        <LoadFailure title={t("detailFailed")} onRetry={query.retry} />
      </>
    );
  if (query.data?.missing)
    return (
      <>
        <PageHeader back={back} title={t("notFound")} />
        <Notice tone="warning" role="alert">
          {t("notFoundNote")}
        </Notice>
      </>
    );
  if (!query.data) return <CardDetailSkeleton />;

  const {
    card,
    invoices,
    limit,
    current,
    charges,
    today,
    obligations,
    installmentCandidates: candidates,
    accounts,
    categories,
  } = query.data.page;
  // A category alone asks for everything the card has in it; with a statement, only for its part.
  const wholeCard = !!chosen && !asked;
  const page = invoicePage(
    {
      invoices: invoices.filter(
        (item) =>
          item.items.length > 0 ||
          item.payments.length > 0 ||
          item.cycle === current,
      ),
      charges,
      current,
    },
    { cycle: asked, categoryId: wholeCard ? undefined : chosen || undefined },
    categories,
  );
  const { invoice, installments } = page;
  const { institution, place } = placeOf(card, { whole: true });
  const named = [
    { id: uncategorizedCategory, name: ledger("uncategorized") },
    ...categoriesInOrder(categories).map(({ id, path }) => ({
      id,
      name: path,
    })),
  ];
  const parents = parentsOf(categories);
  const choices = named.filter(
    ({ id: category }) =>
      category === chosen ||
      (wholeCard
        ? chargesInCategory(charges, category, categories).length > 0
        : category === uncategorizedCategory
          ? page.categoryIds.includes(null)
          : [...subtree(category, parents)].some((id) =>
              page.categoryIds.includes(id),
            )),
  );
  const picked = choices.find(({ id: category }) => category === chosen);
  const lines = wholeCard
    ? categoryLines(charges, chosen, categories)
    : page.purchases;
  const importHref = `/app/imports/new?target=card&id=${card.id}`;
  const both =
    !wholeCard &&
    installments.length > 0 &&
    (page.purchases.length > 0 || !!picked);
  const empty = !invoice?.items.length && !wholeCard;

  const filter = choices.length > 0 && (
    <Select
      aria-label={extras("categoryFilter")}
      value={picked?.id ?? ""}
      onValueChange={(category) =>
        router.push(
          !category
            ? `/app/cards/${card.id}${wholeCard || !invoice ? "" : `?invoice=${invoice.cycle}`}`
            : wholeCard || !invoice
              ? cardCategoryHref(card.id, category)
              : `/app/cards/${card.id}?${new URLSearchParams({ invoice: invoice.cycle, category })}`,
          { scroll: false },
        )
      }
      options={[
        { value: "", label: extras("everyCategory") },
        ...choices.map(({ id: value, name: label }) => ({ value, label })),
      ]}
      className={cn(filterChip(!!picked), "max-w-48")}
      trigger={
        <>
          <span className="truncate">
            {picked?.name ?? extras("allCategories")}
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </>
      }
    />
  );
  const onlyPurchases = lines.every(({ kind }) => kind === "purchase");
  const count = !invoice
    ? null
    : t("cycleCount", {
        kind: onlyPurchases ? "purchases" : "entries",
        count: lines.length,
        from: day(invoice.opening),
        to: day(invoice.closing),
      });
  const purchaseList =
    lines.length > 0 ? (
      <PurchaseLines
        key={`${invoice?.cycle}-${chosen}`}
        cardId={card.id}
        cycle={wholeCard ? undefined : invoice?.cycle}
        month={wholeCard ? undefined : invoice?.closing.slice(0, 7)}
        lines={lines}
        categories={categories}
      />
    ) : (
      <EmptyState
        icon={CategoriesIcon}
        heading="p"
        title={extras("noCategoryPurchases")}
      />
    );
  const tab = (value: "purchases" | "installments", total: string) => ({
    value,
    label: (
      <span className="block py-1.5">
        <span className="block text-[13px]">{t(`${value}Tab`)}</span>
        <MoneyValue
          value={total}
          tone="auto"
          className="mt-0.5 block text-[15px]"
        />
      </span>
    ),
  });
  const showPurchases =
    page.purchases.length > 0 || !!picked || installments.length === 0;
  const payments = invoice?.payments ?? [];
  const searching = typed.trim() !== "";
  const results = searching
    ? searchCard({ charges, invoice, categories }, typed)
    : null;
  // Nothing here but something elsewhere: the answer comes first, without another tap.
  const scope: "statement" | "all" =
    scopeAsked === "all" || scopeAsked === "statement"
      ? scopeAsked
      : results?.statement.lines.length
        ? "statement"
        : "all";

  return (
    <>
      <PageHeader
        back={back}
        title={card.nickname}
        meta={
          <>
            <span className="flex max-w-full min-w-0 items-center gap-1.5">
              <InstitutionMark
                size="xs"
                accent={institution?.accent}
                secondaryAccent={institution?.secondaryAccent}
                logo={institution?.logo}
                icon={CardsIcon}
              />
              <span className="min-w-0 text-[15px] leading-5 text-muted-foreground">
                {place}
              </span>
            </span>
            {card.archived && <Badge tone="neutral">{t("archivedOne")}</Badge>}
          </>
        }
        actions={
          card.archived ? (
            <CardArchiveButton id={card.id} version={card.version} archived />
          ) : (
            <>
              <Button asChild variant="soft" className="max-sm:hidden">
                <Link href={importHref}>{extras("importInvoice")}</Link>
              </Button>
              <Button
                variant="soft"
                className="max-sm:hidden"
                aria-label={t("edit")}
                aria-haspopup="dialog"
                onClick={() => setEditing(true)}
              >
                <PencilLine aria-hidden="true" />
                {t("editShort")}
              </Button>
              <div className="ms-auto sm:hidden">
                <Dropdown
                  label={extras("cardActions")}
                  triggerClassName="flex size-11 items-center justify-center rounded-control hover:bg-subtle"
                  trigger={<Ellipsis aria-hidden="true" className="size-5" />}
                >
                  {(close) => (
                    <>
                      <MenuItem
                        icon={<PencilLine className="size-4" />}
                        onSelect={() => {
                          close();
                          setEditing(true);
                        }}
                      >
                        {t("edit")}
                      </MenuItem>
                      <MenuLink
                        href={importHref}
                        icon={<Upload className="size-4" />}
                      >
                        {extras("importInvoice")}
                      </MenuLink>
                    </>
                  )}
                </Dropdown>
              </div>
              <FormDialog
                floating
                title={t("chargeTitle")}
                triggerLabel={t("chargeAction")}
              >
                <ChargeForm
                  card={{
                    id: card.id,
                    closingDay: card.closingDay,
                    dueDay: card.dueDay,
                    termsHistory: card.termsHistory,
                  }}
                  categories={categories}
                  purchases={refundablePurchases(charges, recordDay)}
                  today={today}
                />
              </FormDialog>
            </>
          )
        }
      />
      {editing && (
        <Modal size="lg" title={t("edit")} onClose={() => setEditing(false)}>
          <CardForm
            card={card}
            accounts={accounts}
            cycles={invoices.map((item) => item.cycle)}
            today={today}
          />
        </Modal>
      )}
      <div className="grid gap-3 sm:gap-4">
        {invoice && (
          <InvoiceAnchor
            card={card}
            invoice={invoice}
            columns={page.columns}
            limit={limit}
            accounts={accounts}
            today={today}
          />
        )}
        {charges.length > 0 && (
          <div className="sm:max-w-82.5">
            <label htmlFor="card-search" className="sr-only">
              {t("searchLabel")}
            </label>
            <SearchInput
              id="card-search"
              maxLength={120}
              autoComplete="off"
              placeholder={t("searchPlaceholder")}
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
                setScopeAsked(null);
              }}
            />
          </div>
        )}
        {results ? (
          <Panel
            title={t("searchTitle", { text: typed.trim() })}
            value={
              results[scope].lines.length > 0 && (
                <MoneyValue value={results[scope].total} tone="auto" />
              )
            }
          >
            <p role="status" className="sr-only">
              {t("searchFound", { count: results[scope].lines.length })}
            </p>
            {results.all.lines.length > 0 && (
              <SegmentedControl
                fill
                className="mb-2 sm:max-w-100"
                name="search-scope"
                aria-label={t("searchScope")}
                value={scope}
                onValueChange={setScopeAsked}
                options={(["statement", "all"] as const).map((value) => ({
                  value,
                  label: t(`searchIn_${value}`, {
                    count: results[value].lines.length,
                  }),
                }))}
              />
            )}
            {results[scope].lines.length > 0 ? (
              <PurchaseLines
                key={`${scope}-${invoice?.cycle}-${typed}`}
                cardId={card.id}
                cycle={scope === "all" ? undefined : invoice?.cycle}
                month={
                  scope === "all" ? undefined : invoice?.closing.slice(0, 7)
                }
                lines={results[scope].lines}
                categories={categories}
              />
            ) : (
              <EmptyState
                icon={SearchX}
                heading="p"
                title={t(
                  scope === "all" ? "searchNothing" : "searchNothingHere",
                )}
              />
            )}
          </Panel>
        ) : empty ? (
          <EmptyState
            icon={InvoiceIcon}
            heading="p"
            title={t("noInvoices")}
            description={t("noInvoicesNote")}
          />
        ) : wholeCard ? (
          <Panel
            title={extras("categoryPurchases", {
              count: lines.length,
              name: picked?.name ?? "",
            })}
            actions={filter}
          >
            {purchaseList}
          </Panel>
        ) : (
          <div
            className={cn(
              "grid items-start gap-3 sm:gap-4",
              // On a phone the two share a card: the installments are one tap away, not a long scroll.
              both &&
                "max-lg:rounded-xl max-lg:border max-lg:border-outline max-lg:bg-card max-lg:px-4 max-lg:py-4 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23.75rem]",
            )}
          >
            {both && (
              <SegmentedControl
                fill
                className="lg:hidden"
                name="invoice-part"
                aria-label={t("invoiceParts")}
                value={part}
                onValueChange={setPart}
                options={[
                  tab("purchases", page.purchasesTotal),
                  tab("installments", page.installmentsTotal),
                ]}
              />
            )}
            {showPurchases && (
              <InvoicePart
                shared={both}
                away={part !== "purchases"}
                title={t("cyclePurchases")}
                note={count}
                filter={filter}
                value={page.purchasesTotal}
              >
                {purchaseList}
              </InvoicePart>
            )}
            {(installments.length > 0 || payments.length > 0) && (
              <div className="grid min-w-0 gap-3 sm:gap-4">
                {installments.length > 0 && invoice && (
                  <InvoicePart
                    shared={both}
                    away={part !== "installments"}
                    title={t("cycleInstallments")}
                    value={page.installmentsTotal}
                  >
                    <InstallmentLines
                      cardId={card.id}
                      cycle={invoice.cycle}
                      lines={installments}
                    />
                  </InvoicePart>
                )}
                {payments.length > 0 && (
                  <InvoicePart shared={both} title={t("payments")}>
                    <ul>
                      {payments.map((payment, index) => (
                        <li
                          key={payment.entryId ?? index}
                          className="relative flex min-h-11 items-center justify-between gap-3 border-b border-divider py-2 text-[15px] leading-5 last:border-0"
                        >
                          {payment.entryId ? (
                            <Link
                              className="font-medium after:absolute after:inset-0 hover:text-primary"
                              href={`/app/transactions/${payment.entryId}`}
                            >
                              {recordDay(payment.date)}
                            </Link>
                          ) : (
                            <span className="font-medium">
                              {recordDay(payment.date)}
                            </span>
                          )}
                          <span className="font-semibold">
                            <MoneyValue value={payment.amount} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </InvoicePart>
                )}
              </div>
            )}
          </div>
        )}
        {!searching && (
          <>
            <ObligationList cardId={card.id} obligations={obligations} />
            <InstallmentGroups
              cardId={card.id}
              charges={charges}
              candidates={candidates}
            />
          </>
        )}
        {!card.archived && !searching && (
          <Card className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <p className="min-w-0 text-sm leading-5 text-muted-foreground">
              {t("archiveNote")}
            </p>
            <CardArchiveButton
              id={card.id}
              version={card.version}
              archived={false}
            />
          </Card>
        )}
      </div>
    </>
  );
}
