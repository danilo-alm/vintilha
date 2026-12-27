import { useState, type ReactNode } from "react";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useTranslations } from "use-intl";
import {
  useMovementSupport,
  usePayeeSuggestions,
} from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import { chargeKinds, type ChargeKind } from "@/modules/cards/domain/card";
import { correctableKinds } from "@/modules/cards/read-models/card-page";
import {
  chargeRefunds,
  refundablePurchases,
} from "@/modules/cards/read-models/cards";
import { isPositive } from "@/modules/transactions/read-models/amounts";
import {
  chargeAnswers,
  cycleChoices,
  describedAs,
  installmentGroups,
  maxInstallments,
  movementProblems,
  movementView,
  newMovement,
  purchaseSteps,
  type MovementAnswers,
  type MovementContext,
} from "@/modules/transactions/read-models/movement-answers";
import {
  movementCategories,
  movementWrite,
  withInstallments,
} from "@/modules/transactions/read-models/movement-form";
import { useWrite } from "~/data/use-write";
import { NameField } from "~/entries/name-field";
import { labelMark } from "~/entries/pieces";
import { PurchaseFlow } from "~/entries/purchase-flow";
import {
  BigMoney,
  DateField,
  FieldGroup,
  Segmented,
  SelectField,
  TextField,
} from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { useMoney } from "~/ui/text";
import { useWholeMonth, type CardCharge, type CardPage } from "./parts";

/** What a card registers: purchases, refunds and what the issuer charges. */
export function ChargeForm({
  page,
  charge,
  refundFor,
  title,
  children,
}: {
  page: CardPage;
  /** Correcting a record instead of adding one. */
  charge?: CardCharge;
  /** Opened from this purchase: only its refund is recorded. */
  refundFor?: CardCharge;
  title: string;
  children?: ReactNode;
}) {
  const { card, charges, today } = page;
  const t = useTranslations("EntryFlow");
  const c = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const l = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const day = useRecordDay();
  const month = useWholeMonth();
  const money = useMoney();
  const router = useRouter();
  const write = useWrite();
  const support = useMovementSupport();
  const payees = usePayeeSuggestions();
  const [requestId] = useState(() => crypto.randomUUID());
  const [tried, setTried] = useState(false);

  const purchases = refundablePurchases(charges, day, charge).filter(
    ({ id }) => !refundFor || id === refundFor.id,
  );
  const refunded = charge && chargeRefunds(charges, charge).refunded;
  const [answers, setAnswers] = useState<MovementAnswers>(() =>
    charge
      ? chargeAnswers(charge)
      : newMovement(
          today,
          refundFor && {
            chargeKind: "refund",
            refundOf: refundFor.id,
            amount: purchases[0]?.available ?? "",
            description: extras("refundOfName", {
              name: refundFor.description,
            })
              .slice(0, 160)
              .trim(),
          },
        ),
  );
  const change = (patch: Partial<MovementAnswers>) =>
    setAnswers((before) => ({ ...before, ...patch }));
  const { categories, categoryIds, incomeCategoryIds } = movementCategories(
    page.categories.map((label) => ({ ...label, parentId: label.parentId })),
  );
  const context: MovementContext = {
    accounts: [],
    cards: [
      {
        id: card.id,
        nickname: "",
        closingDay: card.closingDay,
        dueDay: card.dueDay,
        termsHistory: card.termsHistory,
      },
    ],
    fixedPlaceId: card.id,
    usual: support.usual,
    suggestions: support.suggestions,
    rules: support.rules,
    categoryIds,
    incomeCategoryIds,
    purchases,
    refunded: isPositive(refunded) ? refunded : null,
  };
  const view = movementView(answers, context);
  const problems = tried ? movementProblems(answers, context) : [];
  const alone = view.installmentNumber !== null;
  const several = view.planned && view.installments > 1;
  const errorOf = (field: string) =>
    !problems.includes(field)
      ? null
      : field === "installments" || field === "cycle"
        ? t(`error_${field}`)
        : field === "refundOf"
          ? extras("refundOfError")
          : x(`error_${field as "amount"}`);
  const amountError = problems.includes("belowRefunded")
    ? extras("belowRefundedError")
    : problems.includes("aboveRefundable")
      ? `${extras("aboveRefundableError")} ${money(
          purchases.find(({ id }) => id === view.refundOf)?.available ?? null,
          "BRL",
        )}`
      : errorOf("amount");
  const kinds = charge
    ? correctableKinds(charge, refunded)
    : refundFor
      ? []
      : chargeKinds;
  const quick = ["purchase", "refund"] as const;
  const chosen = quick.find((kind) => kind === answers.chargeKind) ?? "other";
  const setKind = (chargeKind: ChargeKind) => {
    setTried(false);
    change({ chargeKind });
  };
  const kindOption = (kind: ChargeKind) => ({
    value: kind,
    label: c(`kind_${kind}`),
  });
  const plan =
    several && !alone
      ? installmentGroups(answers.amount, view.installments)
          .map(
            (group) =>
              `${t("times", { count: group.count })} ${money(group.amount, "BRL")}`,
          )
          .join(" + ")
      : "";
  const flow = charge ? null : purchaseSteps(answers, context);

  const save = async () => {
    if (movementProblems(answers, context).length) {
      setTried(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    const { url, method, body } = movementWrite(
      answers,
      context,
      requestId,
      charge,
    );
    if (await write.send(url, method, body)) router.back();
  };

  return (
    <Sheet
      title={title}
      onSave={() => void save()}
      saving={write.pending}
      error={write.error}
    >
      {children}
      {!charge && !refundFor && (
        <Segmented
          label={c("chargeKind")}
          value={chosen}
          onChange={(kind) => setKind(kind === "other" ? "fee" : kind)}
          options={[...quick, "other" as const].map((kind) => ({
            value: kind,
            label: kind === "other" ? t("other") : c(`kind_${kind}`),
          }))}
        />
      )}
      <BigMoney
        label={t(alone ? "installmentAmount" : "amount")}
        value={answers.amount}
        onChange={(amount) => change({ amount })}
        error={amountError}
        autoFocus={!charge && !refundFor}
      />
      <FieldGroup>
        {(charge ? kinds.length > 1 : chosen === "other" && !refundFor) && (
          <SelectField
            label={c("chargeKind")}
            value={answers.chargeKind}
            options={kinds
              .filter(
                (kind) => charge || (kind !== "purchase" && kind !== "refund"),
              )
              .map(kindOption)}
            onChange={(kind) => setKind(kind as ChargeKind)}
          />
        )}
        {view.refund && !refundFor && (
          <SelectField
            label={t("refundOf")}
            value={view.refundOf}
            placeholder={purchases.length ? undefined : c("noPurchases")}
            options={purchases.map(({ id, label, available }) => ({
              value: id,
              label,
              note: money(available, "BRL"),
            }))}
            onChange={(refundOf) => change({ refundOf })}
            error={errorOf("refundOf")}
          />
        )}
        {view.refund ? (
          <TextField
            label={l("description")}
            value={answers.description}
            onChangeText={(description) => change({ description })}
            maxLength={160}
            returnKeyType="done"
            error={errorOf("description")}
          />
        ) : (
          <NameField
            label={l("description")}
            known={support.suggestions}
            value={answers.description}
            onChange={(description) => change({ description })}
            onChoose={(known) =>
              setAnswers((before) => describedAs(before, known))
            }
            maxLength={160}
            error={errorOf("description")}
          />
        )}
        {view.categorized && (
          <SelectField
            label={l("categoryId")}
            value={view.categoryId}
            options={[
              { value: "", label: l("uncategorized"), mark: labelMark() },
              ...categories.map((label) => ({
                value: label.id,
                label: label.path,
                mark: labelMark(label),
              })),
            ]}
            onChange={(categoryId) => change({ categoryId })}
          />
        )}
        <DateField
          label={l("date")}
          value={answers.date}
          onChange={(date) => change({ date })}
          error={errorOf("date")}
        />
        {!view.refund && (
          <NameField
            label={c("merchant")}
            known={payees}
            value={view.payee}
            onChange={(payee) => change({ payee })}
            onChoose={({ name }) => change({ payee: name })}
            maxLength={120}
            error={errorOf("payee")}
          />
        )}
      </FieldGroup>
      <FieldGroup note={plan || undefined}>
        {view.planned && (
          <SelectField
            label={t("installments")}
            value={String(view.installments)}
            onChange={(count) =>
              setAnswers((before) =>
                withInstallments(before, view, Number(count)),
              )
            }
            options={Array.from({ length: maxInstallments }, (_, index) => ({
              value: String(index + 1),
              label: index ? t("times", { count: index + 1 }) : t("inFull"),
            }))}
            error={errorOf("installments")}
          />
        )}
        {several && (
          <SelectField
            label={t("record")}
            value={String(view.installmentNumber ?? "")}
            onChange={(number) =>
              change({ installmentNumber: number ? Number(number) : null })
            }
            options={[
              { value: "", label: t("whole") },
              ...Array.from({ length: view.installments }, (_, index) => ({
                value: String(index + 1),
                label: t("onlyOne", { number: index + 1 }),
              })),
            ]}
          />
        )}
        <SelectField
          label={t(several && !alone ? "firstStatement" : "statement")}
          value={view.cycle}
          onChange={(cycle) => change({ cycle })}
          options={cycleChoices(
            movementView({ ...answers, cycle: "" }, context).cycle,
            answers.cycle,
          ).map((cycle) => ({ value: cycle, label: month(cycle) }))}
          error={errorOf("cycle")}
        />
      </FieldGroup>
      {flow && <PurchaseFlow steps={flow} today={today} />}
    </Sheet>
  );
}
