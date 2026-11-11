"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Receipt, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Meter } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import {
  PageSkeletonClient,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton-client";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { refundablePurchases } from "./refundable-purchases";
import { CardArchiveButton } from "./card-archive-button";
import { CardForm } from "./card-form";
import { CardIdentity } from "./card-identity";
import { CardDetailQueryError, useCardDetailQuery } from "./card-detail-query";
import { ChargeForm } from "./charge-form";
import { InstallmentGroups } from "./installment-groups";
import { InvoiceCard } from "./invoice-card";
import { ObligationList } from "./obligation-list";

function CardDetailSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonLine size="xs" className="mb-1 w-20" />
      <SkeletonHeader
        actions={
          <>
            <SkeletonButton className="w-28" />
            <SkeletonButton className="w-20" />
          </>
        }
      />
      <div className="mb-3 rounded-xl border border-divider p-4">
        <SkeletonLine className="w-32" />
        <SkeletonLine className="mt-2 w-2/3" />
        <SkeletonLine className="mt-3 h-2 w-full" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className="rounded-xl border border-divider p-4">
            <SkeletonLine className="w-1/2" />
            <SkeletonLine className="mt-2 w-3/4" />
            <SkeletonLine className="mt-5 w-full" />
          </div>
        ))}
      </div>
    </PageSkeletonClient>
  );
}

export function CardDetailClient({ id }: { id: string }) {
  const query = useCardDetailQuery(id);
  const expanded = useSearchParams().get("invoice") ?? undefined;
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const format = useFormatter();
  if (query.isError) {
    const missing =
      query.error instanceof CardDetailQueryError && query.error.status === 404;
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} />
        <Notice tone={missing ? "warning" : "danger"} role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {t("retry")}
          </button>
        </Notice>
      </div>
    );
  }
  if (!query.data) return <CardDetailSkeleton />;

  const {
    card,
    invoices,
    limit,
    charges,
    today,
    obligations,
    installmentCandidates: candidates,
    accounts: activeAccounts,
    categories,
  } = query.data;
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const purchases = refundablePurchases(charges, day);
  const shown = invoices.filter(
    (invoice) => invoice.items.length > 0 || invoice.payments.length > 0,
  );
  const current = shown.filter((invoice) => invoice.status !== "future");
  const future = shown
    .filter((invoice) => invoice.status === "future")
    .reverse();
  const invoiceCard = (invoice: (typeof shown)[number]) => (
    <InvoiceCard
      cardId={card.id}
      invoice={invoice}
      charges={charges}
      accounts={activeAccounts}
      payAccountId={card.payAccountId}
      today={today}
      expanded={invoice.cycle === expanded}
      archived={card.archived}
    />
  );
  const used = limit ? (Number(limit.used) / Number(limit.limit)) * 100 : 0;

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
                description={t("chargeNote")}
                size="lg"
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
      {limit && (
        <Card className="mb-3 p-3.5">
          <section aria-labelledby="limit-heading">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 id="limit-heading" className="text-sm font-semibold">
                {t("limitEstimate")}
              </h2>
              <HelpPopover label={t("limitEstimate")}>
                {t("limitNote")}
              </HelpPopover>
            </div>
            <Meter
              className="mt-2"
              value={used}
              label={t("limitUsed")}
              tone={used >= 90 ? "danger" : used >= 70 ? "warning" : "primary"}
            />
            <StatGrid className="mt-3 grid-cols-3">
              <Stat label={t("limitInformed")}>
                <MoneyValue value={limit.limit} />
              </Stat>
              <Stat label={t("limitUsed")}>
                <MoneyValue value={limit.used} />
              </Stat>
              <Stat label={t("limitAvailable")}>
                <MoneyValue value={limit.available} tone="auto" />
              </Stat>
            </StatGrid>
          </section>
        </Card>
      )}
      <ObligationList cardId={card.id} obligations={obligations} />
      <InstallmentGroups
        cardId={card.id}
        charges={charges}
        candidates={candidates}
      />
      <Section
        title={t("invoices")}
        description={t("invoicesNote")}
        actions={
          !card.archived && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/app/imports/new?target=card&id=${card.id}`}>
                <Upload aria-hidden="true" />
                {extras("importInvoice")}
              </Link>
            </Button>
          )
        }
      >
        {shown.length === 0 ? (
          <EmptyState
            icon={Receipt}
            heading="p"
            title={t("noInvoices")}
            description={t("noInvoicesNote")}
          />
        ) : (
          <>
            {current.length > 0 && (
              <ul className="grid items-start gap-3 xl:grid-cols-2">
                {current.map((invoice) => (
                  <li key={invoice.cycle} className="min-w-0">
                    {invoiceCard(invoice)}
                  </li>
                ))}
              </ul>
            )}
            {future.length > 0 && (
              <Disclosure
                variant="card"
                className={current.length > 0 ? "mt-3" : undefined}
                open={future.some((invoice) => invoice.cycle === expanded)}
                summary={extras("futureInvoices", { count: future.length })}
                meta={
                  <span className="hidden text-xs font-normal text-muted-foreground sm:inline">
                    {extras("futureInvoicesNote")}
                  </span>
                }
              >
                <ul className="grid items-start gap-3 xl:grid-cols-2">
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
    </>
  );
}
