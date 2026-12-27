import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { AccountSheet, type AccountPage } from "~/accounts/fields";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  SwitchField,
  TextField,
} from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { Notice } from "~/ui/layout";

/** `?calculated=true` starts from the earlier opening balance worked out from the movements. */
export default function AccountBalance() {
  const b = useTranslations("Balances");
  const { id, calculated } = useLocalSearchParams<{
    id: string;
    calculated?: string;
  }>();
  return (
    <AccountSheet id={id} title={b("formTitle")}>
      {(page) => <BalanceForm page={page} calculated={!!calculated} />}
    </AccountSheet>
  );
}

const problemsOf = ({ amount }: { amount: string }) =>
  /^-?\d{1,12}(\.\d{1,2})?$/u.test(normalizeAmount(amount)) ? [] : ["amount"];

/** D-28: the informed balance is the one immediately before the movements of its date. */
function BalanceForm({
  page: { account, summary, today },
  calculated,
}: {
  page: AccountPage;
  calculated: boolean;
}) {
  const b = useTranslations("Balances");
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const { reference } = summary;
  const start = (calculated && summary.earlierOpening) || reference;
  const { values, set, bad, ready } = useAnswers(
    () => ({
      date: start?.date ?? today,
      amount: start?.amount ?? "",
      note: reference?.note ?? "",
    }),
    problemsOf,
  );
  const save = async () => {
    if (!ready()) return;
    const saved = await send(`/api/accounts/${account.id}/balance`, "PUT", {
      version: reference?.version ?? null,
      date: values.date,
      amount: normalizeAmount(values.amount),
      note: values.note,
    });
    if (saved) router.back();
  };
  return (
    <Sheet
      title={b("formTitle")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      {calculated && summary.earlierOpening && (
        <Notice tone="neutral">{b("calculatedNote")}</Notice>
      )}
      <BigMoney
        label={
          account.currency === "BRL"
            ? b("amount")
            : extras("amountIn", { currency: account.currency })
        }
        allowNegative
        currency={account.currency}
        value={values.amount}
        onChange={(amount) => set({ amount })}
        error={bad("amount", b("amountError"))}
      />
      <FieldGroup note={b("dateHint")}>
        <SwitchField
          label={t("overdrawn")}
          value={values.amount.startsWith("-")}
          onChange={(on) =>
            set({
              amount: on ? `-${values.amount}` : values.amount.replace("-", ""),
            })
          }
        />
        <DateField
          label={b("date")}
          value={values.date}
          onChange={(date) => set({ date })}
        />
      </FieldGroup>
      <FieldGroup>
        <TextField
          label={b("note")}
          multiline
          maxLength={300}
          value={values.note}
          onChangeText={(note) => set({ note })}
        />
      </FieldGroup>
    </Sheet>
  );
}
