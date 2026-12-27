import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { useCardsCollection } from "@/lib/entity-selectors";
import { useCardMessage } from "@/modules/cards/components/card-message";
import { useSuggestedCardName } from "@/modules/cards/components/suggested-name";
import {
  newCardAnswers,
  newCardOf,
  newCardProblems,
  otherBank,
  type CardAnswers,
} from "@/modules/cards/read-models/card-answers";
import { institutionsForCard } from "@/modules/institutions/suggestions";
import { EndingField, StatementDays } from "~/cards/card-fields";
import { useWrite } from "~/data/use-write";
import { FieldGroup, FieldRow, MoneyField, SelectField } from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { InstitutionPicker } from "~/institutions/picker";
import { appPath } from "~/navigation";
import { accountOption } from "~/planning/parts";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import { CardsIcon } from "@/components/icons";
import { InstitutionMark, Sign } from "~/ui/icon";
import { Text } from "~/ui/text";

/** The bank everyone knows by its logo, and then what the bill says. */
export default function NewCard() {
  const today = todayInBrazil();
  const t = useTranslations("Cards");
  const bankT = useTranslations("BankChoice");
  const router = useRouter();
  const accounts = useCardsCollection(today.slice(0, 7)).data?.accounts ?? [];
  const suggestedFor = useSuggestedCardName();
  const message = useCardMessage();
  const { pending, error, create } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const [choosing, setChoosing] = useState(true);
  const cardOf = (answers: CardAnswers) =>
    newCardOf(answers, "", t("openInvoiceName"));
  const { values, set, refused, ready } = useAnswers(
    newCardAnswers,
    (answers: CardAnswers) => newCardProblems(cardOf(answers)),
  );
  const errorOf = (field: string) =>
    refused.includes(field)
      ? field === "openInvoice"
        ? t("amountError")
        : message(field, values)
      : null;
  if (choosing)
    return (
      <InstitutionPicker
        title={t("new")}
        question={t("bankQuestion")}
        suggested={institutionsForCard(accounts)}
        other={{ value: otherBank, label: bankT("notListed") }}
        onChoose={(bank) => {
          set({
            bank,
            // The suggestion is only a start: a name already written stays.
            ...((!values.nickname ||
              values.nickname === suggestedFor(values.bank)) && {
              nickname: suggestedFor(bank),
            }),
          });
          setChoosing(false);
        }}
      />
    );
  const save = async () => {
    if (!ready()) return;
    const saved = await create("/api/cards", cardOf(values), requestId);
    if (!saved) return;
    const id = (saved.card as { id?: string } | undefined)?.id;
    router.dismiss();
    if (id) router.push(appPath(`/app/cards/${id}`));
  };
  const bank = findInstitution(values.bank);
  return (
    <Sheet
      title={t("new")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      <FieldGroup>
        <FieldRow label={t("bankLine")} onPress={() => setChoosing(true)}>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 8,
            }}
          >
            <InstitutionMark
              institutionId={values.bank}
              icon={CardsIcon}
              size={24}
            />
            <Text size="field" numberOfLines={1} style={{ flexShrink: 1 }}>
              {bank ? everydayName(bank) : t("otherBank")}
            </Text>
            <Sign
              name={{ ios: "chevron.up.chevron.down", android: "unfold_more" }}
              size={13}
            />
          </View>
        </FieldRow>
      </FieldGroup>
      <StatementDays
        answers={values}
        today={today}
        errorOf={errorOf}
        onChange={set}
      />
      <FieldGroup title={t("optional")} note={t("limitNote")}>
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
          placeholder="0000"
        />
        {accounts.length > 0 && (
          <SelectField
            label={t("payWith")}
            value={values.payAccountId}
            options={[
              { value: "", label: t("notInformed") },
              ...accounts.map(accountOption),
            ]}
            onChange={(payAccountId) => set({ payAccountId })}
          />
        )}
      </FieldGroup>
      <FieldGroup note={t("openInvoiceNote")}>
        <MoneyField
          label={t("openInvoice")}
          value={values.openInvoice}
          onChange={(openInvoice) => set({ openInvoice })}
          error={errorOf("openInvoice")}
        />
      </FieldGroup>
    </Sheet>
  );
}
