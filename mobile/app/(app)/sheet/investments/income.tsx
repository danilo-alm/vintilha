import { useState } from "react";
import { useTranslations } from "use-intl";
import {
  incomeDefaults,
  incomeKinds,
  type Income,
} from "@/modules/investments/domain/portfolio";
import {
  incomeAnswers,
  incomeDetailsOf,
  incomeProblems,
} from "@/modules/investments/read-models/asset-record-answers";
import {
  DateField,
  FieldGroup,
  MoneyField,
  Segmented,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import {
  DecimalField,
  OptionalDateField,
  PendingSheet,
  useAnswers,
  useRecordWrite,
} from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import {
  brokerOptions,
  useAssetPage,
  type AssetPage,
} from "~/investments/use-asset-page";

export default function IncomeSheet() {
  const { id, page } = useAssetPage();
  const t = useTranslations("Investments");
  const income = page?.view.incomes.find(
    (item) => item.income.id === id,
  )?.income;
  if (!page || (id && !income))
    return <PendingSheet title={t(id ? "editIncome" : "addIncome")} />;
  return <IncomeForm page={page} income={income} />;
}

function IncomeForm({ page, income }: { page: AssetPage; income?: Income }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const { asset, incomes } = page.view;
  const [record] = useState(income);
  const details = (answers: ReturnType<typeof incomeAnswers>) =>
    incomeDetailsOf(answers, asset.id);
  const { values, set, bad, ready } = useAnswers(
    () => {
      const defaults = incomeDefaults(
        asset,
        incomes.map((item) => item.income),
      );
      const start = incomeAnswers(page.today, record, defaults);
      return record
        ? start
        : { ...start, kind: defaults.kind as string, status: "received" };
    },
    (answers) => incomeProblems(details(answers)),
  );
  const write = useRecordWrite("/api/investments/incomes");
  const perUnit = values.entryMode === "per-unit";
  return (
    <Sheet
      title={t(record ? "editIncome" : "addIncome")}
      onSave={() => {
        if (ready()) void write.save(details(values), record, record && "edit");
      }}
      saving={write.pending}
      error={write.error}
    >
      <Segmented
        label={t("incomeStatus")}
        options={(["received", "expected"] as const).map((status) => ({
          value: status,
          label: extras(`incomeStatus_${status}`),
        }))}
        value={values.status as "received" | "expected"}
        onChange={(status) => set({ status })}
      />
      <Segmented
        label={t("entryMode")}
        options={[
          { value: "total", label: t("mode_total") },
          { value: "per-unit", label: t("mode_unit") },
        ]}
        value={values.entryMode as "total" | "per-unit"}
        onChange={(entryMode) => set({ entryMode })}
      />
      <FieldGroup title={asset.ticker ?? asset.name}>
        {perUnit ? (
          <DecimalField
            label={t("incomeUnit")}
            value={values.unitValue}
            onChange={(unitValue) => set({ unitValue })}
            error={bad("unitValue", extras("priceError"))}
          />
        ) : (
          <MoneyField
            label={t("incomeTotal")}
            value={values.total}
            onChange={(total) => set({ total })}
            error={bad("total", extras("priceError"))}
          />
        )}
        <SelectField
          label={t("incomeKind")}
          value={values.kind}
          options={incomeKinds.map((kind) => ({
            value: kind,
            label: t(`income_${kind}`),
          }))}
          onChange={(kind) => set({ kind })}
          error={bad("kind", t("invalidField"))}
        />
        <DateField
          label={t("incomeDate")}
          value={values.date}
          onChange={(date) => set({ date })}
          error={bad("date", t("invalidField"))}
        />
        <SelectField
          label={extras("incomeAccountLine")}
          value={values.accountId}
          options={[{ value: "", label: t("none") }, ...brokerOptions(page)]}
          onChange={(accountId) => set({ accountId })}
        />
      </FieldGroup>
      <FieldGroup
        note={extras(values.gross ? "incomeGross_yes" : "incomeGross_no")}
      >
        <SwitchField
          label={t("gross")}
          value={values.gross}
          onChange={(gross) => set({ gross })}
        />
      </FieldGroup>
      <FieldGroup note={`${t("eligibleHint")} ${t("rightsDateHint")}`}>
        <DecimalField
          label={t("eligibleQuantity")}
          value={values.eligibleQuantity}
          onChange={(eligibleQuantity) => set({ eligibleQuantity })}
          error={bad("eligibleQuantity", extras("quantityError"))}
        />
        {!!values.eligibleQuantity && (
          <SelectField
            label={t("quantityBasis")}
            value={values.quantityBasis}
            options={(["declared", "estimated"] as const).map((basis) => ({
              value: basis,
              label: t(`basis_${basis}`),
            }))}
            onChange={(quantityBasis) => set({ quantityBasis })}
          />
        )}
        <OptionalDateField
          label={extras("incomeRightsLine")}
          value={values.rightsDate}
          start={values.date}
          onChange={(rightsDate) => set({ rightsDate })}
          error={bad("rightsDate", t("invalidField"))}
        />
      </FieldGroup>
      <FieldGroup>
        <TextField
          label={extras("itemNoteLine")}
          multiline
          maxLength={300}
          value={values.note}
          onChangeText={(note) => set({ note })}
        />
      </FieldGroup>
    </Sheet>
  );
}
