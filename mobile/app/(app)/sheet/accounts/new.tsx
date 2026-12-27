import { useState } from "react";
import { Alert, View } from "react-native";
import { useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { CashIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { accountTypeIcon } from "@/modules/accounts/components/account-type-icon";
import { useSuggestedAccountName } from "@/modules/accounts/components/suggested-name";
import type { AccountType } from "@/modules/accounts/domain/account";
import {
  accountDetailsOf,
  accountProblems,
  choosePlace,
  newAccountAnswers,
  otherPlace,
  typesFor,
  type AccountAnswers,
} from "@/modules/accounts/read-models/account-answers";
import { currencyLabel } from "@/modules/currencies/components/format";
import { currencies } from "@/modules/currencies/domain/fx";
import { findInstitution } from "@/modules/institutions/catalog";
import { everydayName } from "@/modules/institutions/everyday-name";
import { mostUsedInstitutions } from "@/modules/institutions/suggestions";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { AccountEnding } from "~/accounts/fields";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  FieldRow,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { InstitutionPicker } from "~/institutions/picker";
import { appPath } from "~/navigation";
import { IconTile, InstitutionMark, Sign } from "~/ui/icon";
import { Card, Row } from "~/ui/layout";
import { Text } from "~/ui/text";

const problemsOf = (answers: AccountAnswers) =>
  accountProblems(accountDetailsOf(answers, ""));

/** Where the money is, what kind of account it is, and then only the balance is left to type. */
export default function NewAccount() {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const locale = useLocale();
  const router = useRouter();
  const today = todayInBrazil();
  const { pending, error, send } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState<"place" | "type" | "details">("place");
  const suggestedFor = useSuggestedAccountName();
  const { values, set, bad, ready } = useAnswers(newAccountAnswers, problemsOf);
  if (step === "place")
    return (
      <InstitutionPicker
        title={t("new")}
        question={t("placeQuestion")}
        suggested={mostUsedInstitutions}
        other={{ value: otherPlace, label: t("cashOrOther"), icon: CashIcon }}
        onChoose={(place) => {
          set({
            ...choosePlace(values, place),
            // The name suggested for another bank goes with it.
            ...(values.nickname === suggestedFor(values.place, values.type) && {
              nickname: "",
            }),
          });
          setStep("type");
        }}
      />
    );
  if (step === "type") {
    const types = typesFor(values.place);
    return (
      <Sheet title={t("new")}>
        <Text size="heading" weight="semibold">
          {t("typeQuestion")}
        </Text>
        <Card flush>
          {types.map((type, index) => (
            <Row
              key={type}
              last={index === types.length - 1}
              lead={<IconTile icon={accountTypeIcon[type]} />}
              title={t(type)}
              onPress={() => {
                set({
                  type,
                  // The suggestion is only a start: a name already written stays.
                  nickname:
                    values.nickname &&
                    values.nickname !== suggestedFor(values.place, values.type)
                      ? values.nickname
                      : suggestedFor(values.place, type),
                });
                setStep("details");
              }}
            />
          ))}
        </Card>
      </Sheet>
    );
  }
  const institution = findInstitution(values.place);
  const type = values.type as AccountType;
  const date = values.balanceDate || today;
  const typed = normalizeAmount(values.openingBalance);
  const balance = /\d/u.test(typed) ? typed : null;
  const save = async () => {
    if (!ready()) return;
    const created = (await send(
      "/api/accounts",
      "POST",
      accountDetailsOf(values, ""),
      { "Idempotency-Key": requestId },
    )) as { account: { id: string } } | null;
    if (!created) return;
    const { id } = created.account;
    // The account exists from here on: a balance that could not be saved is asked again on its
    // page, never by creating the account twice.
    const saved =
      balance === null ||
      (await send(`/api/accounts/${id}/balance`, "PUT", {
        version: null,
        date,
        amount: balance,
        note: "",
      }));
    router.dismiss();
    router.push(appPath(`/app/accounts/${id}`));
    if (!saved) Alert.alert(t("savedWithoutBalance"));
  };
  const change = (
    <Sign
      name={{ ios: "chevron.up.chevron.down", android: "unfold_more" }}
      size={13}
    />
  );
  return (
    <Sheet
      title={t("new")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      <BigMoney
        label={t(date === today ? "howMuch" : "howMuchOn")}
        allowNegative
        currency={values.currency}
        value={values.openingBalance}
        onChange={(openingBalance) => set({ openingBalance })}
      />
      <FieldGroup note={t("openingBalanceHint")}>
        {type !== "cash" && (
          // The number keyboard of a phone has no minus sign.
          <SwitchField
            label={t("overdrawn")}
            value={values.openingBalance.startsWith("-")}
            onChange={(on) =>
              set({
                openingBalance: on
                  ? `-${values.openingBalance}`
                  : values.openingBalance.replace("-", ""),
              })
            }
          />
        )}
        <DateField
          label={t("balanceOf")}
          value={date}
          onChange={(balanceDate) => set({ balanceDate })}
        />
      </FieldGroup>
      <FieldGroup>
        <FieldRow label={t("bankLine")} onPress={() => setStep("place")}>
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
              institutionId={institution?.id}
              type={type}
              size={24}
            />
            <Text size="field" numberOfLines={1} style={{ flexShrink: 1 }}>
              {institution ? everydayName(institution) : t("noInstitution")}
            </Text>
            {change}
          </View>
        </FieldRow>
        <FieldRow label={t("typeLine")} onPress={() => setStep("type")}>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: spacing[2],
            }}
          >
            <Text size="field" numberOfLines={1} style={{ flexShrink: 1 }}>
              {t(type)}
            </Text>
            {change}
          </View>
        </FieldRow>
        <TextField
          label={t("nameLine")}
          maxLength={80}
          autoComplete="off"
          returnKeyType="done"
          value={values.nickname}
          onChangeText={(nickname) => set({ nickname })}
          error={bad("nickname", t("nicknameError"))}
        />
        <AccountEnding
          value={values.maskedIdentifier}
          onChange={(maskedIdentifier) => set({ maskedIdentifier })}
          error={bad("maskedIdentifier", extras("identifierError"))}
        />
      </FieldGroup>
      <FieldGroup note={extras("currencyForeignHint")}>
        <SelectField
          label={extras("currency")}
          value={values.currency}
          options={currencies.map((code) => ({
            value: code,
            label: currencyLabel(code, locale),
          }))}
          onChange={(currency) => set({ currency })}
        />
      </FieldGroup>
      <FieldGroup note={t("favoriteNote")}>
        <SwitchField
          label={t("favorite")}
          value={values.favorite}
          onChange={(favorite) => set({ favorite })}
        />
      </FieldGroup>
    </Sheet>
  );
}
