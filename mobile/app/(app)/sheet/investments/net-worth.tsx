import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { useNetWorth } from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import { lastInstallmentDate } from "@/modules/investments/domain/performance";
import type { NetWorthItem } from "@/modules/investments/domain/portfolio";
import {
  answersOfItem,
  hasTerms,
  isDebt,
  kindsOf,
  netWorthDetailsOf,
  netWorthProblems,
  newNetWorthAnswers,
  type NetWorthAnswers,
  type NetWorthKind,
} from "@/modules/investments/read-models/net-worth-answers";
import {
  BigMoney,
  DateField,
  FieldGroup,
  MoneyField,
  Segmented,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import {
  confirmRemoval,
  DecimalField,
  PendingSheet,
  useAnswers,
  useRecordWrite,
} from "~/forms/record";
import { useWrite } from "~/data/use-write";
import { Sheet } from "~/forms/sheet";
import { Button } from "~/ui/layout";
import { Text } from "~/ui/text";

type Item = Omit<NetWorthItem, "history">;

export default function NetWorthSheet() {
  const { id, side } = useLocalSearchParams<{ id?: string; side?: string }>();
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const { data } = useNetWorth();
  const item = data?.view.items.find((entry) => entry.id === id);
  if (!data || (id && !item))
    return <PendingSheet title={id ? extras("itemDetails") : t("addItem")} />;
  return (
    <ItemForm
      today={data.view.date}
      side={side === "liability" ? "liability" : "asset"}
      item={item}
    />
  );
}

function ItemForm({
  today,
  side,
  item,
}: {
  today: string;
  side: "asset" | "liability";
  item?: Item;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const common = useTranslations("Common");
  const router = useRouter();
  const day = useRecordDay();
  const [record] = useState(item);
  const kindName = (answers: NetWorthAnswers) =>
    answers.kind ? t(`item_${answers.kind as NetWorthKind}`) : "";
  const details = (answers: NetWorthAnswers) =>
    netWorthDetailsOf(answers, record ? "" : kindName(answers));
  const { values, set, bad, ready } = useAnswers<NetWorthAnswers>(
    () => {
      const start = record
        ? answersOfItem(record)
        : { ...newNetWorthAnswers(today), side, hasTerms: "no" };
      return { ...start, nextDue: start.nextDue || today };
    },
    (answers) => netWorthProblems(details(answers)),
  );
  const write = useRecordWrite("/api/investments/items");
  const archive = useWrite();
  const debt = isDebt(values);
  const terms = hasTerms(values);
  const current = details(values);
  const problems = netWorthProblems(current);
  return (
    <Sheet
      title={record ? record.name : t("addItem")}
      onSave={() => {
        if (ready()) void write.save(details(values), record, record && "edit");
      }}
      saving={write.pending || archive.pending}
      error={write.error ?? archive.error}
    >
      {!record && (
        <Segmented
          label={extras("itemSideQuestion")}
          options={(["asset", "liability"] as const).map((value) => ({
            value,
            label: extras(`itemSide_${value}`),
          }))}
          value={debt ? "liability" : "asset"}
          onChange={(next) => set({ side: next, kind: "" })}
        />
      )}
      <BigMoney
        label={extras(debt ? "itemValueLine_liability" : "itemValueLine_asset")}
        value={values.value}
        autoFocus={!record}
        // A new value is almost always the one of today; the date stays in view.
        onChange={(value) => set({ value, valueDate: today })}
        error={bad("value", extras("itemValueError"))}
      />
      <FieldGroup>
        <SelectField
          label={t("itemKind")}
          value={values.kind}
          options={kindsOf(values).map((kind) => ({
            value: kind,
            label: t(`item_${kind}`),
          }))}
          onChange={(kind) => set({ kind })}
          error={bad("kind", t("invalidField"))}
        />
        <TextField
          label={t("assetName")}
          placeholder={kindName(values)}
          maxLength={80}
          value={values.name}
          onChangeText={(name) => set({ name })}
          error={values.kind ? bad("name", extras("itemNameError")) : null}
        />
        <DateField
          label={t("valueDate")}
          value={values.valueDate}
          max={today}
          onChange={(valueDate) => set({ valueDate })}
          error={bad("valueDate", t("invalidField"))}
        />
        {debt && (
          <MoneyField
            label={extras("itemPrincipalLine")}
            value={values.principal}
            onChange={(principal) => set({ principal })}
            error={bad("principal", extras("itemValueError"))}
          />
        )}
      </FieldGroup>
      {debt && (
        <FieldGroup
          note={
            terms
              ? current.debt && !problems.length
                ? `${extras("itemLastDue", { date: day(lastInstallmentDate(current.debt)) })}. ${extras("annualRateHint")}`
                : extras("annualRateHint")
              : undefined
          }
        >
          <SwitchField
            label={extras("itemTermsQuestion")}
            value={terms}
            onChange={(on) => set({ hasTerms: on ? "yes" : "no" })}
          />
          {terms && (
            <>
              <MoneyField
                label={extras("itemInstallmentLine")}
                value={values.installmentAmount}
                onChange={(installmentAmount) => set({ installmentAmount })}
                error={bad("installmentAmount", extras("itemValueError"))}
              />
              <TextField
                label={extras("installmentsRemaining")}
                placeholder="12"
                keyboardType="number-pad"
                maxLength={3}
                value={values.installmentsRemaining}
                onChangeText={(text) =>
                  set({ installmentsRemaining: text.replace(/\D/g, "") })
                }
                error={bad(
                  "installmentsRemaining",
                  extras("itemRemainingError"),
                )}
              />
              <DateField
                label={extras("itemNextDueLine")}
                value={values.nextDue}
                onChange={(nextDue) => set({ nextDue })}
                error={bad("nextDue", t("invalidField"))}
              />
              <DecimalField
                label={extras("annualRate")}
                value={values.annualRate}
                onChange={(annualRate) => set({ annualRate })}
                error={bad("annualRate", t("invalidField"))}
              />
              <SelectField
                label={extras("itemNatureLine")}
                value={values.debtNature}
                options={(["informed", "estimated"] as const).map((nature) => ({
                  value: nature,
                  label: extras(`nature_${nature}`),
                }))}
                onChange={(debtNature) => set({ debtNature })}
              />
            </>
          )}
        </FieldGroup>
      )}
      <FieldGroup>
        <TextField
          label={extras("itemNoteLine")}
          multiline
          maxLength={300}
          value={values.note}
          onChangeText={(note) => set({ note })}
        />
      </FieldGroup>
      {record && (
        <Button
          variant="danger"
          title={t("archive")}
          pending={archive.pending}
          onPress={() =>
            confirmRemoval({
              title: t("archive"),
              note: record.name,
              confirm: t("archive"),
              cancel: common("cancel"),
              onConfirm: async () => {
                const saved = await archive.send(
                  `/api/investments/items/${record.id}`,
                  "PATCH",
                  {
                    action: "archive",
                    version: record.version,
                    archived: true,
                  },
                );
                if (saved) router.back();
              },
            })
          }
        />
      )}
      {record?.side === "liability" && !record.debt && !terms && (
        <Text size="small" tone="muted-foreground">
          {extras("noDebtTerms")}
        </Text>
      )}
    </Sheet>
  );
}
