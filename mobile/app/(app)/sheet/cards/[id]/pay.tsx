import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { useDayMonth } from "@/lib/use-day-month";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import { CardSheet } from "~/cards/card-sheet";
import { PlaceLine, useWholeMonth, type CardPage } from "~/cards/parts";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  Segmented,
  SelectField,
} from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { EmptyState } from "~/ui/layout";
import { Text } from "~/ui/text";
import { accountOption } from "~/planning/parts";

/** `cycle` says which statement; without it, the one that asks for money first. */
export default function PayInvoice() {
  const t = useTranslations("Cards");
  const { id, cycle } = useLocalSearchParams<{ id: string; cycle?: string }>();
  return (
    <CardSheet id={id} title={t("registerPayment")}>
      {(page) => <PaymentForm page={page} cycle={cycle} />}
    </CardSheet>
  );
}

/** What left the account to settle a statement: all of it, today, from the usual account. */
function PaymentForm({ page, cycle }: { page: CardPage; cycle?: string }) {
  const { card, accounts, today } = page;
  const [invoice] = useState(() =>
    page.invoices.find((item) => item.cycle === (cycle ?? page.current)),
  );
  const t = useTranslations("Cards");
  const a = useTranslations("PersistentAccounts");
  const day = useDayMonth();
  const month = useWholeMonth();
  const router = useRouter();
  const { pending, error, send } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const [accountId, setAccountId] = useState(
    accounts.find((account) => account.id === card.payAccountId)?.id ??
      accounts[0]?.id ??
      "",
  );
  const [amount, setAmount] = useState(invoice?.outstanding ?? "");
  const [date, setDate] = useState(today);
  const [when, setWhen] = useState<"today" | "due" | "other">("today");
  const [refused, setRefused] = useState(false);
  const paying = positiveAmount(amount);
  const title = t("registerPayment");
  if (accounts.length === 0)
    return (
      <Sheet title={title}>
        <EmptyState
          title={t("payNeedsAccount")}
          action={{
            title: a("new"),
            onPress: () => router.replace("/sheet/accounts/new"),
          }}
        />
      </Sheet>
    );
  if (!invoice)
    return (
      <Sheet title={title}>
        <EmptyState title={t("nothingDue")} />
      </Sheet>
    );
  const save = async () => {
    if (!paying) return setRefused(true);
    const saved = await send(`/api/cards/${card.id}/payments`, "POST", {
      requestId,
      cycle: invoice.cycle,
      accountId,
      date,
      amount: paying,
      // Names the outflow in the ledger, in the person's language.
      description: t("payDescription", {
        month: month(invoice.cycle),
        card: card.nickname,
      }),
    });
    if (saved) router.back();
  };
  const ahead = invoice.due > today;
  return (
    <Sheet
      title={title}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      <View style={{ gap: 2 }}>
        <PlaceLine institutionId={card.institutionId} place={card.nickname} />
        <Text size="small" tone="muted-foreground">
          {t("payState", {
            state: invoice.status,
            late: String(invoice.due < today),
            date: day(invoice.due),
          })}
        </Text>
      </View>
      <BigMoney
        label={t("payQuestion")}
        value={amount}
        onChange={setAmount}
        autoFocus={false}
        error={refused && !paying ? t("amountError") : null}
      />
      <View style={{ gap: 12 }}>
        <Segmented
          label={t("payWhen")}
          value={when}
          onChange={(next) => {
            setWhen(next);
            if (next !== "other") setDate(next === "due" ? invoice.due : today);
          }}
          options={[
            { value: "today" as const, label: t("payToday") },
            ...(ahead ? [{ value: "due" as const, label: t("payOnDue") }] : []),
            { value: "other" as const, label: t("payOther") },
          ]}
        />
        <FieldGroup>
          {when === "other" && (
            <DateField label={t("payDate")} value={date} onChange={setDate} />
          )}
          <SelectField
            label={t("payFrom")}
            value={accountId}
            options={accounts.map(accountOption)}
            onChange={setAccountId}
          />
        </FieldGroup>
      </View>
    </Sheet>
  );
}
