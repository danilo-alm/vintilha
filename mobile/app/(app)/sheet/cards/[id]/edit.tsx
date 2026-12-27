import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { CardsIcon } from "@/components/icons";
import { useCardMessage } from "@/modules/cards/components/card-message";
import { useTermsPreview } from "@/modules/cards/components/terms-preview";
import { cardBrands, currentCycle } from "@/modules/cards/domain/card";
import {
  answersOfCard,
  cardDetailsOf,
  cardProblems,
  otherBank,
  type CardAnswers,
} from "@/modules/cards/read-models/card-answers";
import { EndingField, StatementDays } from "~/cards/card-fields";
import { CardSheet } from "~/cards/card-sheet";
import type { CardPage } from "~/cards/parts";
import { TermsReview } from "~/cards/terms-review";
import { useWrite } from "~/data/use-write";
import { FieldGroup, MoneyField, SelectField, TextField } from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { institutionOptions } from "~/institutions/picker";
import { accountOption } from "~/planning/parts";
import { api } from "~/session/api";
import { IconTile } from "~/ui/icon";

export default function EditCard() {
  const t = useTranslations("Cards");
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <CardSheet id={id} title={t("edit")}>
      {(page) => <CardForm page={page} />}
    </CardSheet>
  );
}

const problemsOf = (answers: CardAnswers) =>
  cardProblems(cardDetailsOf(answers, ""));

/** Everything the card says about itself, changed and saved at once. */
function CardForm({ page }: { page: CardPage }) {
  const { card, accounts, invoices, today } = page;
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const router = useRouter();
  const message = useCardMessage();
  const { pending, error, send } = useWrite();
  const { values, set, bad, ready } = useAnswers(
    () => answersOfCard(card),
    problemsOf,
  );
  const [blocked, setBlocked] = useState(false);
  const errorOf = (field: string) => bad(field, message(field, values));
  const details = cardDetailsOf(values, "");
  const refusals = problemsOf(values);
  const current = currentCycle(card, today);
  const [chosenCycle, setFromCycle] = useState<string | null>(null);
  const fromCycle = chosenCycle ?? current;
  // New days, once both are valid: their effect on each statement is shown before saving.
  const newDays =
    refusals.includes("closingDay") ||
    refusals.includes("dueDay") ||
    (details.closingDay === card.closingDay && details.dueDay === card.dueDay)
      ? null
      : {
          closingDay: details.closingDay,
          dueDay: details.dueDay,
          fromCycle,
        };
  const preview = useTermsPreview(card.id, newDays, api);
  const save = async () => {
    if (!ready()) return;
    if (newDays && !preview.invoices) return setBlocked(true);
    const saved = await send(`/api/cards/${card.id}`, "PATCH", {
      action: "edit",
      version: card.version,
      details,
      ...(newDays && { effectiveFromCycle: fromCycle }),
    });
    if (saved) router.back();
  };
  return (
    <Sheet
      title={t("edit")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      <StatementDays
        effect={false}
        answers={values}
        today={today}
        errorOf={errorOf}
        onChange={set}
      />
      {newDays && (
        <TermsReview
          cycles={invoices.map((item) => item.cycle)}
          current={current}
          fromCycle={fromCycle}
          onFromCycle={setFromCycle}
          preview={preview}
          blocked={blocked}
        />
      )}
      <FieldGroup>
        <SelectField
          label={t("bankLine")}
          value={values.bank}
          options={[
            {
              value: otherBank,
              label: t("noInstitution"),
              mark: <IconTile icon={CardsIcon} size={28} />,
            },
            ...institutionOptions(),
          ]}
          onChange={(bank) => set({ bank })}
        />
        <MoneyField
          label={t("limitLine")}
          value={values.creditLimit}
          onChange={(creditLimit) => set({ creditLimit })}
          error={errorOf("creditLimit")}
        />
        <EndingField
          answers={values}
          error={errorOf("last4")}
          onChange={set}
          placeholder={t("notInformed")}
        />
        <SelectField
          label={t("payWith")}
          value={values.payAccountId}
          options={[
            { value: "", label: t("notInformed") },
            ...accounts.map(accountOption),
          ]}
          onChange={(payAccountId) => set({ payAccountId })}
        />
        <TextField
          label={t("productLine")}
          placeholder={t("notInformed")}
          maxLength={80}
          returnKeyType="done"
          value={values.product}
          onChangeText={(product) => set({ product })}
        />
        <SelectField
          label={t("brandLine")}
          value={values.brand}
          options={[
            { value: "", label: t("brandUnknown") },
            ...cardBrands.map((brand) => ({
              value: brand,
              label: extras(`brand_${brand}`),
            })),
          ]}
          onChange={(brand) => set({ brand })}
        />
      </FieldGroup>
    </Sheet>
  );
}
