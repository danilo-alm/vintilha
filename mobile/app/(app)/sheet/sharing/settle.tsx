import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { useSharingDetail } from "@/lib/entity-selectors";
import { me } from "@/modules/sharing/domain/sharing";
import { settlementAmount } from "@/modules/sharing/read-models/sharing-answers";
import { isPositive } from "@/modules/transactions/read-models/amounts";
import { useWrite } from "~/data/use-write";
import { BigMoney, DateField, FieldGroup, SelectField } from "~/forms/fields";
import { PendingSheet, StaticField } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { Notice } from "~/ui/layout";
import { Text, useMoney } from "~/ui/text";

interface Debt {
  description: string;
  iPaid: boolean;
  open: { person: string; amount: string }[];
}

/** One reimbursement: real money in an account, never income or a smaller expense. */
export default function SettleSheet() {
  const { id, person } = useLocalSearchParams<{
    id: string;
    person?: string;
  }>();
  const t = useTranslations("Sharing");
  const { data } = useSharingDetail(id);
  if (!data || data.missing) return <PendingSheet title={t("settle")} />;
  const { expense, obligation, accounts, today } = data.page;
  const iReceive = obligation?.creditor === me;
  const debt: Debt | undefined = expense
    ? {
        description: expense.description,
        iPaid: expense.paidBy === me,
        open: expense.open.filter(({ amount }) => isPositive(amount)),
      }
    : obligation && {
        description: obligation.description,
        iPaid: iReceive,
        open: isPositive(obligation.open)
          ? [
              {
                person: iReceive ? obligation.debtor : obligation.creditor,
                amount: obligation.open,
              },
            ]
          : [],
      };
  return (
    debt && (
      <SettleForm
        id={id}
        debt={debt}
        asked={person}
        accounts={accounts}
        today={today}
      />
    )
  );
}

function SettleForm({
  id,
  debt,
  asked,
  accounts,
  today,
}: {
  id: string;
  debt: Debt;
  asked?: string;
  accounts: readonly { id: string; nickname: string }[];
  today: string;
}) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const money = useMoney();
  const { pending, error, send } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  // What was open when the sheet appeared: the write itself empties it.
  const [open] = useState(debt.open);
  const first = open.find((item) => item.person === asked) ?? open[0];
  const [person, setPerson] = useState(first?.person ?? "");
  const [amount, setAmount] = useState(first?.amount ?? "");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [tried, setTried] = useState(false);
  const limit = open.find((item) => item.person === person)?.amount ?? "0";
  const value = settlementAmount(amount, limit);
  const save = async () => {
    setTried(true);
    if (value === null) return;
    const saved = await send(`/api/sharing/${id}/settle`, "POST", {
      requestId,
      person,
      amount: value,
      accountId,
      date,
    });
    if (saved) router.back();
  };
  return (
    <Sheet
      title={t(debt.iPaid ? "settleReceive" : "settlePay")}
      onSave={() => void save()}
      saving={pending}
      canSave={!!accountId && !!person}
      error={error}
    >
      {!accounts.length && <Notice tone="warning">{t("needAccount")}</Notice>}
      <BigMoney
        label={t("amountLabel")}
        value={amount}
        onChange={setAmount}
        error={tried && value === null ? t("invalidSettlement") : null}
      />
      <Text
        size="small"
        tone="muted-foreground"
        style={{ textAlign: "center" }}
      >
        {`${debt.description} · ${t("openLimit")} ${money(limit)}`}
      </Text>
      <FieldGroup note={t(debt.iPaid ? "settleNoteIn" : "settleNoteOut")}>
        {open.length > 1 ? (
          <SelectField
            label={t("person")}
            value={person}
            options={open.map((item) => ({
              value: item.person,
              label: item.person,
              note: money(item.amount),
            }))}
            onChange={(next) => {
              setPerson(next);
              setAmount(
                open.find((item) => item.person === next)?.amount ?? "",
              );
            }}
          />
        ) : (
          <StaticField label={t("person")}>{person}</StaticField>
        )}
        <SelectField
          label={t("account")}
          value={accountId || null}
          options={accounts.map((account) => ({
            value: account.id,
            label: account.nickname,
          }))}
          onChange={setAccountId}
        />
        <DateField label={t("date")} value={date} onChange={setDate} />
      </FieldGroup>
    </Sheet>
  );
}
