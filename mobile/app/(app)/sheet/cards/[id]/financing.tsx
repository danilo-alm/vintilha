import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { addMonths, obligationTypes } from "@/modules/cards/domain/card";
import {
  isRevolving,
  obligationAnswers,
  obligationDetailsOf,
  obligationProblems,
  obligationReading,
} from "@/modules/cards/read-models/obligation-answers";
import { CardSheet } from "~/cards/card-sheet";
import { useWholeMonth, type CardPage } from "~/cards/parts";
import { useWrite } from "~/data/use-write";
import {
  FieldGroup,
  MoneyField,
  Segmented,
  SelectField,
  TextField,
} from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { Card, EmptyState, Notice } from "~/ui/layout";
import { Money, Text, useMoney } from "~/ui/text";

export default function Financing() {
  const t = useTranslations("CardsExtras");
  const cards = useTranslations("Cards");
  const { id, cycle } = useLocalSearchParams<{ id: string; cycle: string }>();
  return (
    <CardSheet id={id} title={t("obligationsTitle")}>
      {(page) => {
        const invoice = page.invoices.find((item) => item.cycle === cycle);
        return invoice ? (
          <FinancingForm page={page} invoice={invoice} />
        ) : (
          <Sheet title={t("obligationsTitle")}>
            <EmptyState title={cards("nothingDue")} />
          </Sheet>
        );
      }}
    </CardSheet>
  );
}

/**
 * Financing or revolving credit. Every figure comes from the issuer: the charges shown are what
 * will be paid beyond what was financed, never an estimated rate.
 */
function FinancingForm({
  page,
  invoice: { cycle, outstanding },
}: {
  page: CardPage;
  invoice: Pick<CardPage["invoices"][number], "cycle" | "outstanding">;
}) {
  const [invoice] = useState({ cycle, outstanding });
  const t = useTranslations("CardsExtras");
  const cards = useTranslations("Cards");
  const month = useWholeMonth();
  const money = useMoney();
  const router = useRouter();
  const { pending, error, create } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const { values, set, bad, ready } = useAnswers(
    () => ({ ...obligationAnswers(invoice), type: "invoice-installment" }),
    (answers) => obligationProblems(answers, invoice),
  );
  const revolving = isRevolving(values);
  const reading = obligationReading(values, invoice);
  const details = obligationDetailsOf(values, invoice, requestId);
  const known = reading.total !== null && reading.financed !== null;
  const save = async () => {
    if (!ready()) return;
    const saved = await create(
      `/api/cards/${page.card.id}/obligations`,
      details,
      requestId,
    );
    if (saved) router.back();
  };
  return (
    <Sheet
      title={cards("invoiceMonth", { month: month(invoice.cycle, "short") })}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      <Text tone="muted-foreground">{t("obligationDialogNote")}</Text>
      <View style={{ gap: spacing[2] }}>
        <Segmented
          label={t("obligationQuestion")}
          value={values.type}
          onChange={(type) => set({ type })}
          options={obligationTypes.map((type) => ({
            value: type as string,
            label: cards(`kind_${type}`),
          }))}
        />
        <Text size="small" tone="muted-foreground">
          {t(
            revolving
              ? "obligationHint_revolving"
              : "obligationHint_invoice-installment",
          )}
        </Text>
      </View>
      <FieldGroup
        note={`${t("financedHint")} ${money(invoice.outstanding, "BRL")}`}
      >
        <MoneyField
          label={t("summaryFinanced")}
          value={values.financed}
          onChange={(financed) => set({ financed })}
          error={bad(
            "financed",
            t(reading.aboveOutstanding ? "financedAbove" : "financedError"),
          )}
        />
        {!revolving && (
          <TextField
            label={cards("installmentsTab")}
            accessibilityLabel={cards("installments")}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="1–48"
            value={values.count}
            onChangeText={(count) => set({ count: count.replace(/\D/gu, "") })}
            error={bad("count", t("countError"))}
          />
        )}
        <MoneyField
          label={t(revolving ? "obligationCharged" : "obligationInstallment")}
          value={values.installment}
          onChange={(installment) => set({ installment })}
          error={bad("installment", cards("amountError"))}
        />
        <SelectField
          label={t(revolving ? "revolvingCycle" : "firstCycle")}
          value={values.first}
          onChange={(first) => set({ first })}
          options={Array.from({ length: 12 }, (_, index) => {
            const next = addMonths(invoice.cycle, index + 1);
            return { value: next, label: month(next) };
          })}
          error={bad("first", t("firstCycleError"))}
        />
        <TextField
          label={t("obligationNoteLine")}
          placeholder={cards("optional")}
          maxLength={160}
          returnKeyType="done"
          value={values.note}
          onChangeText={(note) => set({ note })}
          error={bad("note", t("note"))}
        />
      </FieldGroup>
      {known && (
        <Card style={{ gap: spacing[2] }}>
          {(
            [
              ["summaryFinanced", reading.financed],
              ["summaryTotal", reading.total],
              ["charges", reading.charges],
            ] as const
          ).map(([label, value]) => (
            <View
              key={label}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: spacing[3],
              }}
            >
              <Text tone="muted-foreground">{t(label)}</Text>
              <Money weight="semibold" value={value} />
            </View>
          ))}
          <Text size="small" tone="muted-foreground">
            {t(revolving ? "summaryRevolving" : "summaryPlan", {
              count: details.installments,
              from: month(details.firstCycle),
              to: month(
                addMonths(details.firstCycle, details.installments - 1),
              ),
              origin: month(invoice.cycle),
            })}
          </Text>
        </Card>
      )}
      {reading.charges?.startsWith("-") && (
        <Notice tone="warning">{t("chargesNegative")}</Notice>
      )}
    </Sheet>
  );
}
