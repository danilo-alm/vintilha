import { useLocalSearchParams, useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { BankIcon } from "@/components/icons";
import { accountTypeIcon } from "@/modules/accounts/components/account-type-icon";
import { accountTypes } from "@/modules/accounts/domain/account";
import {
  accountDetailsOf,
  accountProblems,
  answersOfAccount,
  otherPlace,
  type AccountAnswers,
} from "@/modules/accounts/read-models/account-answers";
import { currencyName } from "@/modules/currencies/components/format";
import {
  AccountEnding,
  AccountSheet,
  type AccountPage,
} from "~/accounts/fields";
import { useWrite } from "~/data/use-write";
import {
  FieldGroup,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import { StaticField, useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { institutionOptions } from "~/institutions/picker";
import { IconTile } from "~/ui/icon";

export default function EditAccount() {
  const t = useTranslations("PersistentAccounts");
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AccountSheet id={id} title={t("edit")}>
      {({ account }) => <AccountForm account={account} />}
    </AccountSheet>
  );
}

const problemsOf = (answers: AccountAnswers) =>
  accountProblems(accountDetailsOf(answers, ""));

/** Everything the account says about itself, changed and saved at once. */
function AccountForm({ account }: { account: AccountPage["account"] }) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const locale = useLocale();
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const { values, set, bad, ready } = useAnswers(
    () => answersOfAccount(account),
    problemsOf,
  );
  const save = async () => {
    if (!ready()) return;
    const saved = await send(`/api/accounts/${account.id}`, "PATCH", {
      action: "edit",
      version: account.version,
      details: accountDetailsOf(values, ""),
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
      <FieldGroup note={t("currencyKept")}>
        <TextField
          label={t("nameLine")}
          maxLength={80}
          autoComplete="off"
          returnKeyType="done"
          value={values.nickname}
          onChangeText={(nickname) => set({ nickname })}
          error={bad("nickname", t("nicknameError"))}
        />
        <SelectField
          label={t("bankLine")}
          value={values.place}
          options={[
            {
              value: otherPlace,
              label: t("noInstitution"),
              mark: <IconTile icon={BankIcon} size={28} />,
            },
            ...institutionOptions(),
          ]}
          onChange={(place) => set({ place })}
        />
        <SelectField
          label={t("typeLine")}
          value={values.type}
          options={accountTypes.map((type) => ({
            value: type,
            label: t(type),
            mark: <IconTile icon={accountTypeIcon[type]} size={28} />,
          }))}
          onChange={(type) => set({ type })}
        />
        <AccountEnding
          value={values.maskedIdentifier}
          onChange={(maskedIdentifier) => set({ maskedIdentifier })}
          error={bad("maskedIdentifier", extras("identifierError"))}
        />
        <StaticField label={extras("currency")}>
          {currencyName(values.currency, locale)}
        </StaticField>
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
