import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { addMonths, type Obligation } from "../domain/card";
import { DeleteAction } from "./delete-action";

/** Financed invoices and revolving credit: debts of the card, kept apart from its purchases. */
export async function ObligationList({
  cardId,
  obligations,
}: {
  cardId: string;
  obligations: (Obligation & { charges: string })[];
}) {
  const t = await getTranslations("CardsExtras");
  const cardsT = await getTranslations("Cards");
  const format = await getFormatter();
  const month = (cycle: string) =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  if (obligations.length === 0) return null;
  return (
    <Section title={t("obligationsTitle")} description={t("obligationsNote")}>
      <ul className="grid items-start gap-3 md:grid-cols-2">
        {obligations.map((item) => (
          <li
            key={item.id}
            id={`obligation-${item.id}`}
            className="min-w-0 scroll-mt-20"
          >
            <Card className="p-3.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="min-w-0 text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
                  {item.note || cardsT(`kind_${item.type}`)}
                </h3>
                {item.note && (
                  <Badge tone={item.type === "revolving" ? "warning" : "info"}>
                    {cardsT(`kind_${item.type}`)}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                <Link
                  href={`/app/cards/${cardId}?invoice=${item.cycle}#invoice-${item.cycle}`}
                  className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-0"
                >
                  {t("obligationOrigin", { month: month(item.cycle) })}
                </Link>
                {" · "}
                {item.type === "revolving"
                  ? t("obligationBackOne", { month: month(item.firstCycle) })
                  : t("obligationBackMany", {
                      count: item.installments,
                      from: month(item.firstCycle),
                      to: month(
                        addMonths(item.firstCycle, item.installments - 1),
                      ),
                    })}
              </p>
              <StatGrid className="mt-2.5 grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
                <Stat label={t("summaryFinanced")}>
                  <MoneyValue
                    className="whitespace-normal!"
                    value={item.financedAmount}
                  />
                </Stat>
                <Stat
                  label={t(
                    item.type === "revolving"
                      ? "obligationCharged"
                      : "obligationInstallment",
                  )}
                >
                  <MoneyValue
                    className="whitespace-normal!"
                    value={item.installmentAmount}
                  />
                </Stat>
                <Stat label={t("charges")}>
                  <MoneyValue
                    className="whitespace-normal!"
                    value={item.charges}
                    tone="auto"
                  />
                </Stat>
              </StatGrid>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-2">
                <p className="min-w-0 flex-1 basis-40 text-xs leading-4 text-muted-foreground">
                  {t("informedShort")}
                </p>
                <DeleteAction
                  url={`/api/cards/${cardId}/obligations/${item.id}`}
                  title={t("obligationRemoveTitle")}
                  description={t("obligationRemoveNote", {
                    month: month(item.cycle),
                  })}
                  triggerLabel={t("obligationRemove")}
                  confirmLabel={t("obligationRemove")}
                  conflictMessage={t("deleteChanged")}
                  reviewHref={`/app/cards/${cardId}`}
                  triggerVariant="ghost"
                  triggerSize="sm"
                />
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </Section>
  );
}
