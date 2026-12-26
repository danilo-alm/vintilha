"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Upload } from "lucide-react";
import { InvoiceIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { cn } from "@/lib/utils";
import { LimitBar } from "./limit-bar";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { CardDetailSkeleton } from "./card-detail-skeleton";
import { Section } from "@/components/ui/panel";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Select } from "@/components/ui/select";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import {
  chargesInCategory,
  openInvoices,
  refundablePurchases,
} from "../read-models/cards";
import { cardCategoryHref } from "../presentation/category-href";
import { CardArchiveButton } from "./card-archive-button";
import { CardForm } from "./card-form";
import { CardIdentity } from "./card-identity";
import { useCardDetail } from "@/lib/entity-selectors";
import { CategoryPurchases } from "./category-purchases";
import { ChargeForm } from "./charge-form";
import { InstallmentGroups } from "./installment-groups";
import { InvoiceCard } from "./invoice-card";
import { ObligationList } from "./obligation-list";

export function CardDetailClient({ id }: { id: string }) {
  const query = useCardDetail(id);
  const router = useRouter();
  const search = useSearchParams();
  const expanded = search.get("invoice") ?? undefined;
  const chosen = search.get("category") ?? "";
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  const format = useFormatter();
  const missing = query.data?.missing === true;
  if (query.error || missing) {
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} />
        <Notice tone={missing ? "warning" : "danger"} role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </div>
    );
  }
  if (!query.data || query.data.missing) return <CardDetailSkeleton />;

  const {
    card,
    invoices,
    limit,
    current: currentCycle,
    charges,
    today,
    obligations,
    installmentCandidates: candidates,
    accounts: activeAccounts,
    categories,
  } = query.data.page;
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const purchases = refundablePurchases(charges, day);
  const shown = invoices.filter(
    (invoice) => invoice.items.length > 0 || invoice.payments.length > 0,
  );
  const main = invoices.find((invoice) => invoice.cycle === currentCycle);
  // Open and unpaid invoices ask for something; the paid ones are history.
  const { toPay, open } = openInvoices(shown);
  const current = [...toPay, ...open];
  const paid = shown.filter((invoice) => invoice.status === "paid");
  const future = shown
    .filter((invoice) => invoice.status === "future")
    .reverse();
  // Only the categories this card has something in, and the one that was asked for.
  const choices = [
    { id: uncategorizedCategory, name: ledger("uncategorized") },
    ...categories,
  ].filter(
    ({ id: category }) =>
      category === chosen || chargesInCategory(charges, category).length > 0,
  );
  const picked = choices.find(({ id: category }) => category === chosen);
  const matching = picked && chargesInCategory(charges, picked.id);
  const invoiceCard = (invoice: (typeof shown)[number]) => (
    <InvoiceCard
      cardId={card.id}
      cardName={card.nickname}
      invoice={invoice}
      charges={charges}
      accounts={activeAccounts}
      payAccountId={card.payAccountId}
      today={today}
      // The page opens on the purchases of the current invoice, unless another one was asked for.
      expanded={invoice.cycle === (expanded ?? currentCycle)}
      archived={card.archived}
      primary={invoice === toPay[0]}
    />
  );

  return (
    <>
      <PageHeader
        back={{ href: "/app/cards", label: t("back") }}
        title={card.nickname}
        description={`${t("cycleDays", { closing: card.closingDay, due: card.dueDay })} · BRL`}
        actions={
          <>
            {!card.archived && (
              <FormDialog
                title={t("chargeTitle")}
                triggerLabel={t("chargeAction")}
                triggerShort={ledger("entryShort")}
                triggerVariant={toPay.length > 0 ? "outline" : "default"}
                description={t("chargeNote")}
              >
                <ChargeForm
                  card={{
                    id: card.id,
                    closingDay: card.closingDay,
                    dueDay: card.dueDay,
                    termsHistory: card.termsHistory,
                  }}
                  categories={categories}
                  purchases={purchases}
                  today={today}
                />
              </FormDialog>
            )}
            <FormDialog
              title={t("edit")}
              triggerLabel={t("edit")}
              triggerIcon="pencil"
              triggerVariant="outline"
              size="lg"
            >
              <CardForm
                card={card}
                accounts={activeAccounts}
                cycles={invoices.map((invoice) => invoice.cycle)}
                today={today}
              />
            </FormDialog>
            <CardArchiveButton
              id={card.id}
              version={card.version}
              archived={card.archived}
            />
          </>
        }
        meta={
          <>
            <CardIdentity card={card} />
            {card.brand && (
              <Badge tone="neutral">{extras(`brand_${card.brand}`)}</Badge>
            )}
            {card.archived && <Badge tone="neutral">{t("archivedOne")}</Badge>}
          </>
        }
      />
      {(main || limit) && (
        <Anchor
          className="mb-3"
          bodyClassName={cn(
            "grid gap-5",
            main &&
              limit &&
              "md:grid-cols-2 md:gap-0 md:divide-x md:divide-divider",
          )}
        >
          {main && (
            <AnchorFigure
              className={limit ? "md:pe-6" : undefined}
              label={t(
                main.status === "open" ? "openInvoice" : "pendingInvoices",
              )}
              value={<MoneyValue value={main.outstanding} tone="auto" />}
              aside={
                <span
                  className={
                    main.status === "overdue" ? "text-danger" : undefined
                  }
                >
                  {t(main.status === "overdue" ? "overdueSince" : "dueOn", {
                    date: day(main.due),
                  })}
                </span>
              }
            />
          )}
          {limit && (
            <AnchorFigure
              className={
                main
                  ? "border-t border-divider pt-4 md:border-t-0 md:ps-6 md:pt-0"
                  : undefined
              }
              label={t("limitAvailable")}
              value={<MoneyValue value={limit.available} tone="auto" />}
              help={t("limitNote")}
            >
              <LimitBar limit={limit} className="mt-3" bare />
            </AnchorFigure>
          )}
        </Anchor>
      )}
      <Section
        title={
          picked && matching
            ? extras("categoryPurchases", {
                count: matching.length,
                name: picked.name,
              })
            : t("invoices")
        }
        description={picked ? undefined : t("invoicesNote")}
        actions={
          <>
            {choices.length > 0 && (
              <Select
                key={picked?.id ?? ""}
                aria-label={extras("categoryFilter")}
                className="w-48 max-w-full max-sm:grow"
                defaultValue={picked?.id ?? ""}
                onValueChange={(category) =>
                  router.push(
                    category
                      ? cardCategoryHref(card.id, category)
                      : `/app/cards/${card.id}`,
                    { scroll: false },
                  )
                }
                options={[
                  { value: "", label: extras("allCategories") },
                  ...choices.map(({ id: value, name: label }) => ({
                    value,
                    label,
                  })),
                ]}
              />
            )}
            {!card.archived && !picked && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/app/imports/new?target=card&id=${card.id}`}>
                  <Upload aria-hidden="true" />
                  {extras("importInvoice")}
                </Link>
              </Button>
            )}
          </>
        }
      >
        {matching ? (
          <CategoryPurchases cardId={card.id} charges={matching} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={InvoiceIcon}
            heading="p"
            title={t("noInvoices")}
            description={t("noInvoicesNote")}
          />
        ) : (
          <>
            {current.length > 0 && (
              <ul
                className={cn(
                  "grid items-start gap-3",
                  current.length > 1 && "xl:grid-cols-2",
                )}
              >
                {current.map((invoice) => (
                  <li key={invoice.cycle} className="min-w-0">
                    {invoiceCard(invoice)}
                  </li>
                ))}
              </ul>
            )}
            {paid.length > 0 && (
              <Disclosure
                variant="card"
                className={current.length > 0 ? "mt-3" : undefined}
                // With nothing to pay and nothing open, the history is all there is to see.
                open={
                  current.length === 0 ||
                  paid.some((invoice) => invoice.cycle === expanded)
                }
                summary={extras("previousInvoices", { count: paid.length })}
              >
                <ul
                  aria-label={t("paidInvoices")}
                  className="rows rounded-xl border border-outline bg-card"
                >
                  {paid.map((invoice) => (
                    <li key={invoice.cycle}>{invoiceCard(invoice)}</li>
                  ))}
                </ul>
              </Disclosure>
            )}
            {future.length > 0 && (
              <Disclosure
                variant="card"
                className={
                  current.length + paid.length > 0 ? "mt-3" : undefined
                }
                open={future.some((invoice) => invoice.cycle === expanded)}
                summary={extras("futureInvoices", { count: future.length })}
                meta={
                  <span className="hidden text-xs font-normal text-muted-foreground sm:inline">
                    {extras("futureInvoicesNote")}
                  </span>
                }
              >
                <ul
                  className={cn(
                    "grid items-start gap-3",
                    future.length > 1 && "xl:grid-cols-2",
                  )}
                >
                  {future.map((invoice) => (
                    <li key={invoice.cycle} className="min-w-0">
                      {invoiceCard(invoice)}
                    </li>
                  ))}
                </ul>
              </Disclosure>
            )}
          </>
        )}
      </Section>
      <ObligationList cardId={card.id} obligations={obligations} />
      <InstallmentGroups
        cardId={card.id}
        charges={charges}
        candidates={candidates}
      />
    </>
  );
}
