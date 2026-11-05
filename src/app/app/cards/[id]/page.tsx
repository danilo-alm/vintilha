import { HelpPopover } from "@/components/ui/help-popover";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { isApplicationFailure } from "@/modules/access/application/access";
import { Receipt, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Meter } from "@/components/ui/meter";
import { Section } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatGrid } from "@/components/ui/stat";
import { CardIdentity } from "@/modules/cards/components/card-identity";
import { CardArchiveButton } from "@/modules/cards/components/card-archive-button";
import { CardForm } from "@/modules/cards/components/card-form";
import { ChargeForm } from "@/modules/cards/components/charge-form";
import { InstallmentGroups } from "@/modules/cards/components/installment-groups";
import { InvoiceCard } from "@/modules/cards/components/invoice-card";
import { ObligationList } from "@/modules/cards/components/obligation-list";
import { refundablePurchases } from "@/modules/cards/components/refundable-purchases";
import { MoneyValue } from "@/modules/transactions/components/money-value";

export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invoice?: string }>;
}) {
  const { id } = await params;
  const { invoice: expanded } = await searchParams;
  const { cards, accounts, ledger, cookie } = await privatePage();
  const t = await getTranslations("Cards");
  const extras = await getTranslations("CardsExtras");
  const format = await getFormatter();
  let view;
  try {
    view = await cards.invoices(cookie, id);
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound") notFound();
    throw error;
  }
  const {
    card,
    invoices,
    limit,
    charges,
    today,
    obligations,
    installmentCandidates: candidates,
  } = view;
  const activeAccounts = (await accounts.list(cookie)).filter(
    (a) => !a.archived,
  );
  const categories = (await ledger.labels(cookie)).filter(
    (l) => l.type === "category",
  );
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const purchases = refundablePurchases(charges, day);
  const shown = invoices.filter(
    (i) => i.items.length > 0 || i.payments.length > 0,
  );
  // What needs attention comes first; planned cycles stay a click away.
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
                  categories={categories.map((c) => ({
                    id: c.id,
                    name: c.name,
                  }))}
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
