"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { addMonths } from "@/modules/cards/domain/card";
import type { TargetKind } from "../read-models/csv-mapping";
import type { Destination } from "./wizard-types";
import { Field, FieldLegend } from "@/components/ui/field";
import { RadioCard } from "@/components/ui/radio";

const kinds = [
  { kind: "account", icon: AccountsIcon },
  { kind: "card", icon: CardsIcon },
  { kind: "operations", icon: InvestmentsIcon },
] as const;

const asOptions = (destinations: readonly Destination[]) =>
  destinations.map((item) => ({
    value: item.id,
    label: item.hint ? `${item.label} · ${item.hint}` : item.label,
    icon: (
      <InstitutionMark
        size="xs"
        logo={item.logo}
        accent={item.accent}
        secondaryAccent={item.secondaryAccent}
      />
    ),
  }));

export function TargetStep({
  kind,
  onKind,
  destinations,
  selected,
  onSelected,
  cycle,
  onCycle,
}: {
  kind: TargetKind;
  onKind: (kind: TargetKind) => void;
  destinations: Destination[];
  selected: string;
  onSelected: (id: string) => void;
  cycle: string;
  onCycle: (cycle: string) => void;
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  const card = destinations.find((item) => item.id === selected);
  const center = card?.currentCycle;
  const offsets = [2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12];
  const cycles = center
    ? [
        ...new Set([
          ...offsets.map((offset) => addMonths(center, offset)),
          ...(cycle ? [cycle] : []),
        ]),
      ].sort((a, b) => b.localeCompare(a))
    : [];
  const years = [...new Set(cycles.map((value) => value.slice(0, 4)))];
  const selectedYear = cycle.slice(0, 4);
  const selectedMonth = cycle.slice(5, 7);
  const months = cycles
    .filter((value) => value.startsWith(`${selectedYear}-`))
    .map((value) => value.slice(5, 7))
    .sort();
  const selectYear = (year: string) => {
    const sameMonth = `${year}-${selectedMonth}`;
    onCycle(
      cycles.includes(sameMonth)
        ? sameMonth
        : (cycles.find((value) => value.startsWith(`${year}-`)) ?? cycle),
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="min-w-0">
        <FieldLegend>{t("targetLegend")}</FieldLegend>
        <div className="grid gap-2 sm:grid-cols-3">
          {kinds.map(({ kind: value, icon }) => (
            <RadioCard
              key={value}
              name="import-target"
              value={value}
              checked={kind === value}
              onChange={() => onKind(value)}
              className="h-full items-center"
              icon={<IconTile icon={icon} size="sm" />}
              title={t(`kind_${value}`)}
              description={t(`kindHint_${value}`)}
            />
          ))}
        </div>
      </fieldset>
      {destinations.length === 0 ? (
        <Notice tone="warning" role="note">
          {t(`noDestination_${kind}`)}{" "}
          <Link
            className="font-medium text-primary hover:underline"
            href={kind === "card" ? "/app/cards" : "/app/accounts"}
          >
            {t(`noDestinationAction_${kind}`)}
          </Link>
        </Notice>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="import-destination" label={t(`destination_${kind}`)}>
            <Select
              options={asOptions(destinations)}
              value={selected}
              onValueChange={onSelected}
            />
          </Field>
          {kind === "card" && (
            <fieldset className="min-w-0">
              <FieldLegend className="flex min-h-5 items-center gap-1.5">
                {t("invoiceTarget")}
                <span className="-my-3 flex items-center">
                  <HelpPopover label={t("invoiceTarget")}>
                    {t("invoiceTargetHint")}
                  </HelpPopover>
                </span>
              </FieldLegend>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(5.5rem,0.65fr)] gap-2">
                <Select
                  id="import-cycle-month"
                  aria-label={t("invoiceMonth")}
                  options={months.map((value) => ({
                    value,
                    label: format.dateTime(
                      new Date(`${selectedYear}-${value}-15T12:00:00Z`),
                      { month: "long", timeZone: "UTC" },
                    ),
                  }))}
                  value={selectedMonth}
                  onValueChange={(month) => onCycle(`${selectedYear}-${month}`)}
                />
                <Select
                  id="import-cycle-year"
                  aria-label={t("invoiceYear")}
                  options={years.map((year) => ({ value: year, label: year }))}
                  value={selectedYear}
                  onValueChange={selectYear}
                />
              </div>
            </fieldset>
          )}
          {kind === "operations" && (
            <HelpPopover label={t(`destination_${kind}`)}>
              {t("operationsHint")}
            </HelpPopover>
          )}
        </div>
      )}
    </div>
  );
}
