import { useState } from "react";
import { useTranslations } from "use-intl";
import { causes } from "@/modules/investments/domain/portfolio";
import {
  declarationAnswers,
  declarationDetailsOf,
  declarationProblems,
} from "@/modules/investments/read-models/asset-record-answers";
import {
  DateField,
  FieldGroup,
  MoneyField,
  SelectField,
  TextField,
} from "~/forms/fields";
import {
  DecimalField,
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
import { Notice } from "~/ui/layout";

type Declaration = AssetPage["view"]["declarations"][number];

export default function DeclarationSheet() {
  const { id, page } = useAssetPage();
  const t = useTranslations("Investments");
  const declaration = page?.view.declarations.find((item) => item.id === id);
  if (!page || (id && !declaration))
    return (
      <PendingSheet title={t(id ? "reviseDeclaration" : "declarePosition")} />
    );
  return <DeclarationForm page={page} declaration={declaration} />;
}

function DeclarationForm({
  page,
  declaration,
}: {
  page: AssetPage;
  declaration?: Declaration;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const [record] = useState(declaration);
  const details = (answers: ReturnType<typeof declarationAnswers>) =>
    declarationDetailsOf(answers, page.view.asset.id);
  const { values, set, bad, ready } = useAnswers(
    () =>
      declarationAnswers(
        { accountId: page.brokers[0]?.id ?? "", date: page.today },
        record,
      ),
    (answers) => declarationProblems(details(answers)),
  );
  const write = useRecordWrite("/api/investments/declarations");
  return (
    <Sheet
      title={t(record ? "reviseDeclaration" : "declarePosition")}
      onSave={() => {
        if (ready()) void write.save(details(values), record);
      }}
      saving={write.pending}
      canSave={page.brokers.length > 0}
      error={write.error}
    >
      {!page.brokers.length && (
        <Notice tone="warning">{t("needBroker")}</Notice>
      )}
      <FieldGroup
        title={page.view.asset.ticker ?? page.view.asset.name}
        note={`${t("quantityHint")} ${t("costHint")}`}
      >
        <DecimalField
          label={t("quantity")}
          value={values.quantity}
          onChange={(quantity) => set({ quantity })}
          error={bad("quantity", extras("quantityError"))}
        />
        <MoneyField
          label={t("costTotal")}
          value={values.costTotal}
          onChange={(costTotal) => set({ costTotal })}
          error={bad("costTotal", t("invalidField"))}
        />
      </FieldGroup>
      <FieldGroup note={t("effectiveDateHint")}>
        <DateField
          label={t("effectiveDate")}
          value={values.effectiveDate}
          max={page.today}
          onChange={(effectiveDate) => set({ effectiveDate })}
          error={bad("effectiveDate", t("invalidField"))}
        />
        <SelectField
          label={t("brokerAccount")}
          value={values.accountId}
          options={brokerOptions(page)}
          onChange={(accountId) => set({ accountId })}
          error={bad("accountId", t("invalidField"))}
        />
        <SelectField
          label={t("cause")}
          value={values.cause}
          options={causes.map((cause) => ({
            value: cause,
            label: t(`cause_${cause}`),
          }))}
          onChange={(cause) => set({ cause })}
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
