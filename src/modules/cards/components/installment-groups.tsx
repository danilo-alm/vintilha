"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Section } from "@/components/ui/panel";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Charge, InstallmentGroupCandidate } from "../domain/card";
import { InstallmentAction } from "./installment-actions";

/**
 * Isolated installments that may be one purchase and wait for an answer, then the ones already
 * associated, behind a line. Only recorded installments are listed: the missing ones stay unconfirmed.
 */
export function InstallmentGroups({
  cardId,
  charges,
  candidates,
}: {
  cardId: string;
  charges: Array<Omit<Charge, "requestId">>;
  candidates: InstallmentGroupCandidate[];
}) {
  const t = useTranslations("CardsExtras");
  const format = useFormatter();
  const month = (cycle: string) =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const linked = [
    ...new Set(
      charges.flatMap((item) => (item.planGroupId ? [item.planGroupId] : [])),
    ),
  ].map((groupId) => ({
    groupId,
    members: charges.filter((item) => item.planGroupId === groupId),
  }));
  const offered = candidates
    .filter(({ refused }) => !refused)
    .map(({ chargeIds }) => ({
      key: chargeIds.join(),
      groupId: undefined,
      chargeIds,
      members: chargeIds.flatMap(
        (id) => charges.find((item) => item.id === id) ?? [],
      ),
    }));
  const known = linked.map(({ groupId, members }) => ({
    key: groupId,
    groupId,
    chargeIds: undefined,
    members,
  }));
  if (offered.length + known.length === 0) return null;
  const list = (
    groups: readonly ((typeof offered)[number] | (typeof known)[number])[],
  ) => (
    <ul className="grid items-start gap-3 md:grid-cols-2">
      {groups.map(({ key, groupId, chargeIds, members }) => {
        const ordered = [...members].sort(
          (a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0),
        );
        const of = ordered[0]?.installments ?? 0;
        const missing = of - ordered.length;
        const name = ordered[0]?.merchant || ordered[0]?.description;
        return (
          <li key={key} className="min-w-0">
            <Card className="p-3.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="min-w-0 text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
                  {name}
                </h3>
                <Badge tone={groupId ? "neutral" : "warning"}>
                  {t(
                    !groupId
                      ? "installmentInferred"
                      : members.some((item) => item.planLink === "inferred")
                        ? "installmentAutomatic"
                        : "installmentLinked",
                  )}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                {t("installmentKnown", {
                  list: format.list(
                    ordered.map((item) => String(item.installmentNumber)),
                  ),
                  of,
                })}
              </p>
              <ul className="mt-1.5 divide-y divide-divider text-[13px]">
                {ordered.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/app/cards/${cardId}/charges/${item.id}`}
                      className="-mx-1.5 flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-md px-1.5 py-1 hover:bg-subtle pointer-fine:min-h-8"
                    >
                      <span className="min-w-0">
                        {item.installmentNumber}/{item.installments}
                        <span className="text-muted-foreground">
                          {" · "}
                          {t("installmentInvoice", {
                            month: month(item.firstCycle),
                          })}
                        </span>
                      </span>
                      <MoneyValue value={item.amount} />
                    </Link>
                  </li>
                ))}
              </ul>
              {missing > 0 && (
                <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
                  {t("installmentMissing", { count: missing })}
                </p>
              )}
              <div className="mt-2 flex justify-end border-t border-divider pt-2">
                <InstallmentAction
                  cardId={cardId}
                  chargeIds={chargeIds}
                  groupId={groupId}
                />
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
  return (
    <Section title={t("installmentsTitle")} description={t("installmentsNote")}>
      {offered.length > 0 && list(offered)}
      {known.length > 0 && (
        <Disclosure
          variant="card"
          className={offered.length > 0 ? "mt-3" : undefined}
          summary={t("installmentGroups", { count: known.length })}
        >
          {list(known)}
        </Disclosure>
      )}
    </Section>
  );
}
