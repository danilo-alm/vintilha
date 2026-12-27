import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { useRateEffect } from "@/lib/entity-selectors";
import { currencyLabel } from "@/modules/currencies/components/format";
import {
  currencies,
  presentationCurrency,
  type CurrencyCode,
} from "@/modules/currencies/domain/fx";
import {
  rateDetailsOf,
  rateProblems,
} from "@/modules/currencies/read-models/rate-answers";
import { useWrite } from "~/data/use-write";
import { DateField, FieldGroup, SelectField, TextField } from "~/forms/fields";
import { DecimalField, useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { InstitutionMark } from "~/ui/icon";
import { Card } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

const options = currencies.filter((code) => code !== presentationCurrency);

/** BRL for one unit of the currency. Informing the same currency and date replaces the rate. */
export default function NewRate() {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const router = useRouter();
  const asked = useLocalSearchParams<{ currency?: string }>().currency;
  const { pending, error, create } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const { values, set, bad, ready } = useAnswers(
    {
      currency: options.find((code) => code === asked) ?? options[0] ?? "USD",
      rate: "",
      date: todayInBrazil(),
      source: "",
    } as Record<"currency" | "rate" | "date" | "source", string>,
    (answers) => rateProblems(rateDetailsOf(answers, t("manual"))),
  );
  const details = rateDetailsOf(values, t("manual"));
  const effect = useRateEffect(
    rateProblems(details).length
      ? null
      : {
          currency: values.currency as CurrencyCode,
          date: details.date,
          rate: details.rate,
        },
  );
  const save = async () => {
    if (!ready()) return;
    if (await create("/api/ledger/rates", details, requestId)) router.back();
  };
  return (
    <Sheet
      title={t("setRate")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      <FieldGroup note={t("sourceHint")}>
        <SelectField
          label={t("currency")}
          value={values.currency}
          options={options.map((code) => ({
            value: code,
            label: currencyLabel(code, locale),
          }))}
          onChange={(currency) => set({ currency })}
        />
        <DecimalField
          label={t("howMuch", { unit: t("unit", { code: values.currency }) })}
          placeholder="0.00"
          value={values.rate}
          onChange={(rate) => set({ rate })}
          error={bad("rate", t("rateError"))}
        />
        <DateField
          label={t("from")}
          value={values.date}
          onChange={(date) => set({ date })}
          error={bad("date", t("date"))}
        />
        <TextField
          label={t("source")}
          placeholder={t("sourceEmpty")}
          maxLength={120}
          returnKeyType="done"
          value={values.source}
          onChangeText={(source) => set({ source })}
        />
      </FieldGroup>
      {effect.length > 0 && (
        <Card style={{ gap: spacing[2] }}>
          {effect.map(({ account, from, to }) => (
            <View
              key={account.id}
              style={{ flexDirection: "row", gap: 10, alignItems: "center" }}
            >
              <InstitutionMark
                institutionId={account.institutionId}
                type={account.type}
                size={24}
              />
              <Text style={{ flex: 1 }}>
                {from === null
                  ? t.rich("effectNew", {
                      name: account.nickname,
                      to: () => <Money key="to" inline value={to} />,
                    })
                  : t.rich("effect", {
                      name: account.nickname,
                      from: () => <Money key="from" inline value={from} />,
                      to: () => <Money key="to" inline value={to} />,
                    })}
              </Text>
            </View>
          ))}
        </Card>
      )}
    </Sheet>
  );
}
