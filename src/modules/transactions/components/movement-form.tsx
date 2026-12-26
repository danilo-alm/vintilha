"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { BigMoney } from "@/components/forms/big-money";
import { LabelIn } from "@/components/forms/field-control";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { CardsIcon } from "@/components/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateField } from "@/components/ui/date-field";
import { Field, FieldError, FieldLegend } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { FormFooter } from "@/components/ui/form-footer";
import { Notice } from "@/components/ui/notice";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, type SelectOption } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMovementSupport, useOpeningDates } from "@/lib/entity-selectors";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useEntityStore } from "@/lib/private-query-client";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { accountTypeIcon } from "@/modules/accounts/components/account-type-icon";
import type { AccountView } from "@/modules/accounts/domain/account";
import {
  chargeKinds,
  dueDate,
  type Charge,
  type ChargeKind,
} from "@/modules/cards/domain/card";
import { RefundPurchaseInput } from "@/modules/cards/components/refund-purchase-input";
import type { RefundablePurchase } from "@/modules/cards/read-models/cards";
import { findInstitution } from "@/modules/institutions/catalog";
import { addDays } from "@/modules/planning/domain/calendar";
import {
  normalized,
  statuses,
  type EntryKind,
  type EntryView,
  type Label,
} from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { isPositive } from "../read-models/amounts";
import {
  chargeAnswers,
  cycleChoices,
  describedAs,
  entryAnswers,
  installmentGroups,
  maxInstallments,
  movementDetails,
  movementProblems,
  movementView,
  newMovement,
  placedAt,
  purchaseSteps,
  quickCategories,
  quickPlaces,
  type MovementAnswers,
  type MovementCard,
  type MovementContext,
  type UsualPlaces,
} from "../read-models/movement-answers";
import { LabelIcon } from "./label-icon";
import { MoneyValue } from "./money-value";
import {
  answerLines,
  FixedLine,
  MenuLine,
  PillLine,
} from "@/components/forms/answer-lines";
import { MutationError, useMutation } from "./mutation";
import { PurchaseFlow } from "./purchase-flow";
import { KnownNameInput, PayeeInput } from "./payee-input";
import { SplitEditor } from "./split-editor";
import { incomeLabelIcons } from "../domain/starter-labels";
import { StarterCategories } from "./starter-categories";

type FormAccount = Pick<AccountView, "id" | "nickname" | "currency"> &
  Partial<Pick<AccountView, "archived" | "institutionId" | "type">>;
export type FormCard = MovementCard & { institutionId?: string | null };
export type RecordedEntry = Omit<
  Pick<
    EntryView,
    | "id"
    | "version"
    | "kind"
    | "amount"
    | "currency"
    | "accountId"
    | "destinationAccountId"
    | "date"
    | "destinationDate"
    | "description"
    | "payee"
    | "notes"
    | "categoryId"
    | "tagIds"
    | "status"
    | "direction"
    | "destinationAmount"
    | "splits"
  >,
  never
> & { reconciliationId?: EntryView["reconciliationId"] | boolean };

/** Details that wait in a menu until the person wants them. */
type Extra =
  "split" | "arrival" | "record" | "payee" | "tags" | "notes" | "status";
type Draft = {
  answers: MovementAnswers;
  opened: Extra[];
  requestId: string;
  /** Saving goes on to who shares this expense. */
  shares?: boolean;
};
const extraSpace = "gap-1 px-2 pointer-fine:px-2";
const extraButton = cn(
  buttonVariants({ variant: "text", size: "sm" }),
  extraSpace,
);
const quickKinds = ["expense", "income", "transfer"] as const;
const otherKinds = ["adjustment", "reimbursement"] as const;
const quickCharges = ["purchase", "refund"] as const;

const placeOption = (
  { id, nickname, institutionId }: FormCard | FormAccount,
  note: string | undefined,
  icon: React.ComponentProps<typeof InstitutionMark>["icon"],
): SelectOption => {
  const institution = findInstitution(institutionId ?? null);
  return {
    value: id,
    label: note ? `${nickname} · ${note}` : nickname,
    icon: (
      <InstitutionMark
        size="xs"
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        icon={icon}
      />
    ),
  };
};

/**
 * Adding or correcting a movement in one screen: how much, what it was and where. Accounts and
 * cards answer the same question, and everything else either follows what is already known or
 * waits under "Mais".
 */
export function MovementForm({
  accounts,
  labels,
  today,
  entry,
  charge,
  card,
  purchases,
  refunded,
  refundFor,
  initialPlaceId,
  fixedAccountId,
  returnQuery = "",
}: {
  accounts: readonly FormAccount[];
  labels: readonly Pick<Label, "id" | "name" | "type" | "icon" | "parentId">[];
  today: string;
  /** Correcting a record instead of adding one. */
  entry?: RecordedEntry;
  charge?: Omit<Charge, "requestId">;
  /** Opened from this card: only its charges are recorded. */
  card?: FormCard;
  purchases?: readonly RefundablePurchase[];
  refunded?: string;
  /** Opened from this purchase: only its refund is recorded, starting with these answers. */
  refundFor?: { id: string; amount: string; description: string };
  initialPlaceId?: string;
  fixedAccountId?: string;
  returnQuery?: string;
}) {
  const t = useTranslations("EntryFlow");
  const l = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const c = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const payees = useTranslations("Payees");
  const steps = useTranslations("Steps");
  const format = useFormatter();
  const router = useRouter();
  const dialog = useFormDialog();
  const store = useEntityStore();
  const ready = useHydrated();
  const mutation = useMutation();
  const id = useId();
  const support = useMovementSupport();
  const openingDates = useOpeningDates();
  const form = useRef<HTMLFormElement>(null);

  const editing = !!(entry ?? charge);
  const draftName = refundFor
    ? `movement:refund:${refundFor.id}`
    : `movement:${card?.id ?? fixedAccountId ?? initialPlaceId ?? ""}`;
  const fresh = (): Draft => ({
    answers: entry
      ? entryAnswers(entry)
      : charge
        ? chargeAnswers(charge)
        : newMovement(today, {
            placeId: initialPlaceId ?? "",
            ...(refundFor && {
              chargeKind: "refund",
              refundOf: refundFor.id,
              amount: refundFor.amount,
              description: refundFor.description,
            }),
          }),
    opened: [],
    requestId: crypto.randomUUID(),
  });
  const [kept] = useState(() =>
    editing ? undefined : readDraft<Draft>(store, draftName),
  );
  const [draft, setDraft] = useState<Draft>(() => kept ?? fresh());
  const [resumed, setResumed] = useState(!!kept);
  const [touched, setTouched] = useState(!!kept);
  // The usual place is settled before the first answer: it never changes under the person.
  const [usual, setUsual] = useState<UsualPlaces | null>(support.usual);
  if (!touched && usual !== support.usual) setUsual(support.usual);
  const [tried, setTried] = useState(false);
  const [typingDate, setTypingDate] = useState(false);
  // A conciliated record only changes after the person confirms the validated values.
  const [confirming, setConfirming] = useState<unknown>(null);

  const { answers, opened } = draft;
  const context: MovementContext = {
    accounts,
    cards: card ? [card] : entry || fixedAccountId ? [] : support.cards,
    fixedPlaceId: card?.id ?? fixedAccountId,
    usual,
    suggestions: support.suggestions,
    rules: support.rules,
    categoryIds: labels
      .filter(({ type }) => type === "category")
      .map((label) => label.id),
    incomeCategoryIds: labels
      .filter(
        ({ type, icon }) =>
          type === "category" && !!icon && incomeLabelIcons.has(icon),
      )
      .map((label) => label.id),
    purchases,
    refunded: isPositive(refunded) ? refunded : null,
    nameTransfer: (account) =>
      t("transferName", { account }).slice(0, 160).trim(),
  };
  const view = movementView(answers, context);
  const problems = tried ? movementProblems(answers, context) : [];
  const update = (
    next: MovementAnswers,
    shown = opened,
    shares = draft.shares,
  ) => {
    const changed = { ...draft, answers: next, opened: shown, shares };
    setTouched(true);
    setDraft(changed);
    if (editing) return;
    if (next.amount || next.description || next.notes)
      keepDraft(store, draftName, changed);
    else dropDraft(store, draftName);
  };
  const change = (patch: Partial<MovementAnswers>) =>
    update({ ...answers, ...patch });

  // Where the focus goes next, until the person acts again: a menu that closes gives it back to
  // its own button, sometimes after the field it opened is already there.
  const wanted = useRef<string | null>(null);
  const byTouch = useRef(false);
  const settled = (touch: boolean) => {
    wanted.current = null;
    byTouch.current = touch;
  };
  // After a tap on the kind the amount is next; the arrows stay on the kinds.
  const askAmount = () => {
    if (byTouch.current && !answers.amount) wanted.current = "amount";
  };
  const goTo = () => {
    const target =
      wanted.current &&
      form.current?.querySelector<HTMLElement>(
        `[data-focus="${wanted.current}"]`,
      );
    if (!target) return;
    (
      target.querySelector<HTMLElement>("input, textarea") ??
      (target.matches("button") ? target : null)
    )?.focus();
  };
  useEffect(goTo);

  const categories = labels.filter(({ type }) => type === "category");
  const tags = labels.filter(({ type }) => type === "tag");
  const categoryOptions: SelectOption[] = [
    {
      value: "",
      label: l("uncategorized"),
      icon: <LabelIcon icon="uncategorized" />,
    },
    ...categories.map((label) => ({
      value: label.id,
      label: `${label.parentId ? `${labels.find(({ id }) => id === label.parentId)?.name} / ` : ""}${label.name}`,
      icon: <LabelIcon icon={label.icon ?? defaultLabelIcon(label.type)} />,
    })),
  ];
  const accountOptions = accounts.map((account) =>
    placeOption(
      account,
      account.archived ? l("archived") : undefined,
      account.type && accountTypeIcon[account.type],
    ),
  );
  const cardOptions =
    answers.kind === "expense"
      ? context.cards.map((item) => placeOption(item, t("card"), CardsIcon))
      : [];

  const splitting = view.categorized && !view.card && !!answers.parts;
  const planned = view.planned && view.installments > 1;
  const alone = view.installmentNumber !== null;
  // A new movement answers with a tap; a purchase on a card and a correction show what is settled.
  const pills = !editing && !card && !view.card && !view.directed;
  const shows = {
    split: splitting,
    arrival: view.transfer && answers.destinationDate !== null,
    record: alone,
    payee:
      !view.refund &&
      (opened.includes("payee") ||
        (!!view.payee &&
          normalized(view.payee) !== normalized(view.description))),
    tags: !view.card && (opened.includes("tags") || answers.tagIds.length > 0),
    notes: !view.card && (opened.includes("notes") || !!answers.notes),
    status: !view.card && (!!entry || answers.status === "pending"),
  } satisfies Record<Extra, boolean>;
  const offered: Record<Extra, string | false> = {
    status: !view.card && l("pending"),
    split: view.categorized && !view.card && t("split"),
    arrival: view.transfer && t("addArrival"),
    record: planned && t("oneInstallment"),
    payee: !view.refund && (view.card ? c("merchant") : l("payee")),
    tags: !view.card && l("tags"),
    notes: !view.card && l("notes"),
  };
  // Splits with people are in reais and start from one whole expense.
  const shareable = view.card
    ? answers.chargeKind === "purchase" && !alone
    : answers.kind === "expense" && view.currency === "BRL";
  const sharing = shareable && !!draft.shares;
  const splitChoices = [
    ...(offered.split && !splitting
      ? [{ value: "categories", label: t("splitCategories") }]
      : []),
    ...(shareable && !sharing
      ? [{ value: "people", label: t("splitPeople") }]
      : []),
  ];
  const waiting = (Object.keys(offered) as Extra[]).filter(
    (extra) => offered[extra] && !shows[extra],
  );
  // What describes the movement opens together; the rest waits in the menu.
  const about = waiting.filter((extra) =>
    (["payee", "tags", "notes"] as Extra[]).includes(extra),
  );
  const rare = waiting.filter(
    (extra) => extra !== "split" && !about.includes(extra),
  );
  const openAbout = () => {
    wanted.current = about[0]!;
    setTried(false);
    update(answers, [...opened, ...about]);
  };
  const openExtra = (extra: Extra) => {
    wanted.current = extra;
    // What was just opened is not wrong yet.
    setTried(false);
    const part = (categoryId: string) => ({
      key: crypto.randomUUID(),
      categoryId,
      amount: "",
      note: "",
    });
    update(
      extra === "status"
        ? { ...answers, status: "pending" }
        : extra === "record"
          ? { ...answers, installmentNumber: 1 }
          : extra === "arrival"
            ? { ...answers, destinationDate: answers.date }
            : extra === "split"
              ? { ...answers, parts: [part(view.categoryId), part("")] }
              : answers,
      [...opened, extra],
    );
  };

  const day = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const yesterday = addDays(today, -1);
  const dateName = (date: string) =>
    date === today
      ? t("today")
      : date === yesterday
        ? t("yesterday")
        : day(date);
  const statementName = (cycle: string) =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  // Only a card asks about installments, so its own fields carry its own words.
  const message = (field: string) =>
    field === "installments" || field === "cycle"
      ? t(`error_${field}`)
      : field === "refundOf"
        ? extras("refundOfError")
        : field === "placeId"
          ? x("error_accountId")
          : field === "destinationId"
            ? x("error_destinationAccountId")
            : x(`error_${field as "amount"}`);
  const placeOptions = [...accountOptions, ...cardOptions];
  const names = new Map(
    context.cards.map(({ id, nickname }) => [id, nickname]),
  );
  const flow = purchaseSteps(answers, context);
  const errorOf = (field: string) => problems.includes(field) && message(field);
  const amountError = problems.includes("belowRefunded") ? (
    extras("belowRefundedError")
  ) : problems.includes("aboveRefundable") ? (
    <>
      {extras("aboveRefundableError")}{" "}
      <MoneyValue
        value={
          purchases?.find(({ id }) => id === view.refundOf)?.available ?? null
        }
      />
    </>
  ) : (
    errorOf("amount")
  );

  // A movement before the opening balance enters the history but never the balance (D-28).
  const beforeOpening = view.card
    ? []
    : [
        [view.placeId, answers.date] as const,
        ...(view.destination
          ? [[view.destination.id, view.destinationDate] as const]
          : []),
      ].flatMap(([account, date]) => {
        const opening = openingDates.get(account);
        const nickname = accounts.find(({ id }) => id === account)?.nickname;
        return date && opening && nickname && date < opening
          ? [{ account, nickname, opening }]
          : [];
      });

  function finish(result: { entry?: { id: string }; charge?: { id: string } }) {
    dropDraft(store, draftName);
    const saved = result.entry?.id ?? result.charge?.id;
    if (sharing && saved) {
      dialog?.complete(view.card ? c("chargeSaved") : l("saved"));
      router.push(`/app/sharing?split=${saved}`);
      router.refresh();
      return;
    }
    if (view.card) {
      if (dialog) dialog.complete(c("chargeSaved"));
      else notify(c("chargeSaved"));
      if (!card && dialog && !dialog.preserveRoute && result.charge)
        router.push(`/app/cards/${view.card.id}/charges/${result.charge.id}`);
      if (!dialog && !editing) {
        setDraft(fresh());
        setTried(false);
      }
    } else {
      dialog?.complete(l("saved"));
      if (!dialog?.preserveRoute)
        router.push(
          `/app/transactions/${result.entry!.id}${returnQuery ? `?${returnQuery}` : ""}`,
        );
    }
    router.refresh();
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (movementProblems(answers, context).length) {
      setTried(true);
      focusFirstInvalid(event.currentTarget);
      return;
    }
    const { details, ...target } = movementDetails(answers, context);
    if (entry?.reconciliationId) {
      setConfirming(details);
      return;
    }
    const url =
      target.target === "charge"
        ? `/api/cards/${target.cardId}/charges`
        : "/api/ledger/entries";
    const record = entry ?? charge;
    const result = record
      ? await mutation.send(`${url}/${record.id}`, "PATCH", {
          version: record.version,
          details,
        })
      : await mutation.send(url, "POST", {
          requestId: draft.requestId,
          details,
        });
    if (result) finish(result);
  }

  const destinations = accountOptions.filter(
    ({ value }) => !fixedAccountId || value !== fixedAccountId,
  );
  const dateOptions: SelectOption[] = [
    { value: today, label: t("today") },
    { value: yesterday, label: t("yesterday") },
    ...(!answers.date || [today, yesterday].includes(answers.date)
      ? []
      : [{ value: answers.date, label: day(answers.date) }]),
    { value: "other", label: t("otherDate") },
  ];
  const chooseDate = (date: string) => {
    if (date !== "other") return change({ date });
    wanted.current = "date";
    setTypingDate(true);
  };
  const cycleDue =
    view.cycle && view.card?.dueDay
      ? dueDate({ ...view.card, dueDay: view.card.dueDay }, view.cycle)
      : null;
  const kindGroup = (quickKinds as readonly EntryKind[]).includes(answers.kind)
    ? (answers.kind as (typeof quickKinds)[number])
    : "other";
  const chargeGroup = (quickCharges as readonly ChargeKind[]).includes(
    answers.chargeKind,
  )
    ? (answers.chargeKind as (typeof quickCharges)[number])
    : "other";
  const otherCharges = chargeKinds.filter(
    (kind) => !(quickCharges as readonly ChargeKind[]).includes(kind),
  );
  // The kind stays on its side of the refund boundary, and a refunded purchase stays a purchase.
  const chargeChoices = charge
    ? isPositive(refunded)
      ? [charge.kind]
      : chargeKinds.filter(
          (kind) => (kind === "refund") === (charge.kind === "refund"),
        )
    : otherCharges;
  const chargeOptions = chargeChoices.map((kind) => ({
    value: kind,
    label: c(`kind_${kind}`),
  }));
  const setKind = (kind: EntryKind) => {
    setTried(false);
    change({
      kind,
      categoryId: answers.categoryId || null,
      parts: kind === "expense" || kind === "income" ? answers.parts : null,
    });
  };
  const describing = {
    enterKeyHint: "done" as const,
    maxLength: 160,
    value: answers.description,
  };

  return (
    <>
      <form
        ref={form}
        method="post"
        noValidate
        className="@container"
        onPointerDownCapture={() => settled(true)}
        onKeyDownCapture={(event) => {
          // Typing in the field just opened is not leaving it: a slow menu may still take the focus.
          const typing =
            event.key !== "Tab" &&
            (event.target as Element)
              .closest("[data-focus]")
              ?.getAttribute("data-focus") === wanted.current;
          if (!typing) settled(false);
        }}
        onSubmit={(event) => void save(event)}
      >
        {resumed && (
          <p
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-info-soft px-3 py-1 text-[13px] leading-5"
          >
            {steps("resumed")}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                dropDraft(store, draftName);
                setDraft(fresh());
                setResumed(false);
                setTouched(false);
                setTried(false);
              }}
            >
              {steps("restart")}
            </Button>
          </p>
        )}
        {entry?.reconciliationId && (
          <Notice tone="warning" role="note" className="mb-4">
            {x("editReconciledNote")}
          </Notice>
        )}
        <fieldset
          disabled={!ready || mutation.pending}
          className="min-w-0 space-y-4"
        >
          <legend className="sr-only">
            {refundFor
              ? extras("refundTitle")
              : card
                ? c("chargeTitle")
                : l(editing ? "edit" : "new")}
          </legend>
          {!editing &&
            !refundFor &&
            (card ? (
              <SegmentedControl
                fill
                name={`${id}-charge-kind`}
                aria-label={t("kindLegend")}
                value={chargeGroup}
                onValueChange={(kind) => {
                  setTried(false);
                  askAmount();
                  change({
                    chargeKind: kind === "other" ? otherCharges[0]! : kind,
                  });
                }}
                options={[
                  ...quickCharges.map((kind) => ({
                    value: kind,
                    label: c(`kind_${kind}`),
                  })),
                  { value: "other" as const, label: t("other") },
                ]}
              />
            ) : (
              <SegmentedControl
                fill
                className="[&_label]:px-1"
                name={`${id}-kind`}
                aria-label={t("kindLegend")}
                value={kindGroup}
                onValueChange={(kind) => {
                  askAmount();
                  setKind(kind === "other" ? otherKinds[0] : kind);
                }}
                options={[...quickKinds, "other" as const].map((kind) => ({
                  value: kind,
                  label: t(kind),
                }))}
              />
            ))}
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 gap-y-4 @min-[34rem]:grid-cols-2">
            <div data-focus="amount">
              <Field
                label={
                  <LabelIn currency={view.currency}>
                    {t(alone ? "installmentAmount" : "amount")}
                  </LabelIn>
                }
                error={amountError}
              >
                <BigMoney
                  currency={view.currency}
                  autoComplete="off"
                  enterKeyHint="next"
                  value={answers.amount}
                  onValueChange={(amount) => change({ amount })}
                  onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                    // The next question, instead of an error for not having answered it yet.
                    if (event.key !== "Enter" || view.description.trim())
                      return;
                    event.preventDefault();
                    wanted.current = "description";
                    goTo();
                  }}
                />
              </Field>
            </div>
            <div data-focus="description">
              <Field label={l("description")} error={errorOf("description")}>
                {view.transfer || view.directed || view.refund ? (
                  <Input
                    {...describing}
                    autoComplete="off"
                    placeholder={
                      view.transfer && !answers.description
                        ? view.description
                        : undefined
                    }
                    onChange={(event) =>
                      change({ description: event.target.value })
                    }
                  />
                ) : (
                  <KnownNameInput
                    {...describing}
                    known={support.suggestions}
                    onValueChange={(description) => change({ description })}
                    onChoose={(known) => update(describedAs(answers, known))}
                  />
                )}
              </Field>
            </div>
          </div>
          {view.card && isPositive(refunded) && (
            <p className="text-xs text-muted-foreground">
              {extras("alreadyRefunded")} <MoneyValue value={refunded!} />
            </p>
          )}
          {view.refund && !refundFor && (
            <Field label={c("refundOf")} error={errorOf("refundOf")}>
              <RefundPurchaseInput
                purchases={purchases ?? []}
                value={view.refundOf}
                onChoose={(refundOf) => change({ refundOf })}
              />
            </Field>
          )}
          {!editing && !context.fixedPlaceId && !view.directed && (
            <PillLine
              name="placeId"
              label={t(`place_${answers.kind}`)}
              error={errorOf("placeId")}
              quick={quickPlaces(context, answers.kind)}
              options={placeOptions.map((option) => ({
                ...option,
                label: names.get(option.value) ?? option.label,
              }))}
              value={view.placeId}
              more={t("otherPlaces")}
              onChoose={(place) =>
                update(placedAt(answers, context, "placeId", place))
              }
            />
          )}
          {pills && view.transfer && (
            <PillLine
              name="destinationId"
              label={t("destination")}
              error={errorOf("destinationId")}
              quick={destinations
                .map(({ value }) => value)
                .filter((value) => value !== view.placeId)
                .slice(0, 3)}
              options={destinations}
              value={view.destination?.id ?? ""}
              more={t("otherPlaces")}
              onChoose={(place) =>
                update(placedAt(answers, context, "destinationId", place))
              }
            />
          )}
          {pills && view.categorized && !splitting && categories.length > 0 && (
            <PillLine
              name="categoryId"
              label={l("categoryId")}
              error={errorOf("categoryId")}
              quick={quickCategories(
                context,
                answers.kind === "income" ? "income" : "expense",
              )}
              options={categoryOptions}
              value={view.categoryId}
              more={t("allCategories")}
              onChoose={(categoryId) => change({ categoryId })}
            />
          )}
          {pills && !typingDate && answers.date && (
            <PillLine
              name="dateLine"
              label={t("when")}
              error={errorOf("date")}
              quick={[today, yesterday, "other"]}
              options={dateOptions}
              value={answers.date}
              more={t("otherDate")}
              onChoose={chooseDate}
            />
          )}
          <ul className={cn(answerLines, "empty:hidden")}>
            {entry && (
              <FixedLine label={l("kind")}>
                {l(`kindOne_${entry.kind}`)}
              </FixedLine>
            )}
            {!entry && view.directed && (
              <MenuLine
                name="kind"
                label={l("kind")}
                help={x("kindNote")}
                options={otherKinds.map((kind) => ({
                  value: kind,
                  label: l(`kindOne_${kind}`),
                }))}
                value={answers.kind}
                onChoose={(kind) => setKind(kind as EntryKind)}
              />
            )}
            {card &&
              (charge || chargeGroup === "other") &&
              (chargeOptions.length > 1 ? (
                <MenuLine
                  name="chargeKind"
                  label={c("chargeKind")}
                  options={chargeOptions}
                  value={answers.chargeKind}
                  onChoose={(kind) =>
                    change({ chargeKind: kind as ChargeKind })
                  }
                />
              ) : (
                <FixedLine label={c("chargeKind")}>
                  {c(`kind_${answers.chargeKind}`)}
                </FixedLine>
              ))}
            {view.directed && (
              <MenuLine
                name="direction"
                label={l("direction")}
                options={[
                  { value: "in", label: x("directionIn") },
                  { value: "out", label: x("directionOut") },
                ]}
                value={answers.direction}
                onChoose={(direction) =>
                  change({ direction: direction as "in" | "out" })
                }
              />
            )}
            {refundFor && (
              <FixedLine label={t("refundOf")}>
                {purchases?.find(({ id }) => id === refundFor.id)?.label}
              </FixedLine>
            )}
            {(editing || view.directed) && !context.fixedPlaceId && (
              <MenuLine
                name="placeId"
                label={t(`place_${answers.kind}`)}
                error={errorOf("placeId")}
                placeholder={t("choose")}
                options={placeOptions}
                value={view.placeId}
                onChoose={(place) =>
                  update(placedAt(answers, context, "placeId", place))
                }
              />
            )}
            {!pills && view.transfer && (
              <MenuLine
                name="destinationId"
                label={t("destination")}
                error={errorOf("destinationId")}
                placeholder={t("choose")}
                options={destinations}
                value={view.destination?.id ?? ""}
                onChoose={(place) =>
                  update(placedAt(answers, context, "destinationId", place))
                }
              />
            )}
            {view.categorized &&
              !splitting &&
              (!pills || categories.length === 0) && (
                <MenuLine
                  name="categoryId"
                  label={l("categoryId")}
                  error={errorOf("categoryId")}
                  options={categoryOptions}
                  value={view.categoryId}
                  onChoose={(categoryId) => change({ categoryId })}
                />
              )}
            {!pills && !typingDate && answers.date && (
              <MenuLine
                name="dateLine"
                label={l("date")}
                error={errorOf("date")}
                options={dateOptions}
                value={answers.date}
                onChoose={chooseDate}
              >
                {dateName(answers.date)}
              </MenuLine>
            )}
            {view.planned && (
              <MenuLine
                name="installments"
                label={t("installments")}
                error={errorOf("installments")}
                options={Array.from(
                  { length: maxInstallments },
                  (_, index) => ({
                    value: String(index + 1),
                    label: index
                      ? t("times", { count: index + 1 })
                      : t("inFull"),
                  }),
                )}
                value={String(view.installments)}
                onChoose={(value) => {
                  const count = Number(value);
                  change({
                    installments: count,
                    installmentNumber:
                      alone && count > 1
                        ? Math.min(view.installmentNumber!, count)
                        : null,
                  });
                }}
              >
                {planned ? (
                  <InstallmentPlan
                    amount={alone ? "" : answers.amount}
                    count={view.installments}
                  />
                ) : (
                  t("inFull")
                )}
              </MenuLine>
            )}
            {alone && (
              <MenuLine
                name="record"
                label={t("record")}
                help={t("recordHint")}
                options={[
                  { value: "", label: t("whole") },
                  ...Array.from({ length: view.installments }, (_, index) => ({
                    value: String(index + 1),
                    label: t("onlyOne", { number: index + 1 }),
                  })),
                ]}
                value={String(view.installmentNumber ?? "")}
                onChoose={(number) =>
                  change({ installmentNumber: number ? Number(number) : null })
                }
              />
            )}
            {view.card && (
              <MenuLine
                name="cycle"
                label={t(planned && !alone ? "firstStatement" : "statement")}
                help={c("cycleHint")}
                error={errorOf("cycle")}
                placeholder={t("choose")}
                options={cycleChoices(
                  movementView({ ...answers, cycle: "" }, context).cycle,
                  answers.cycle,
                ).map((cycle) => ({
                  value: cycle,
                  label: statementName(cycle),
                }))}
                value={view.cycle}
                onChoose={(cycle) => change({ cycle })}
              >
                {cycleDue && (
                  <span className="first-letter:uppercase">
                    {t("cycleDue", {
                      month: format.dateTime(
                        new Date(`${view.cycle}-15T12:00:00Z`),
                        { month: "short", timeZone: "UTC" },
                      ),
                      date: format.dateTime(new Date(`${cycleDue}T12:00:00Z`), {
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      }),
                    })}
                  </span>
                )}
              </MenuLine>
            )}
            {shows.status && (
              <MenuLine
                name="status"
                label={l("status")}
                options={statuses.map((status) => ({
                  value: status,
                  label: l(status),
                }))}
                value={answers.status}
                onChoose={(status) =>
                  change({ status: status as MovementAnswers["status"] })
                }
              />
            )}
          </ul>
          <p role="status" className="sr-only">
            {view.categoryFrom &&
              !splitting &&
              (view.categoryFrom === "rule"
                ? t("categoryByRule")
                : payees("categoryFilled"))}
          </p>
          {view.categorized && !card && categories.length === 0 && (
            <StarterCategories />
          )}
          {(typingDate || !answers.date) && (
            <div data-focus="date">
              <Field label={l("date")} error={errorOf("date")}>
                <DateField
                  value={answers.date}
                  onChange={(event) => change({ date: event.target.value })}
                />
              </Field>
            </div>
          )}
          {view.crossCurrency && (
            <Field
              label={
                <LabelIn currency={view.destination!.currency}>
                  {l("destinationAmount")}
                </LabelIn>
              }
              error={errorOf("destinationAmount")}
            >
              <MoneyInput
                currency={view.destination!.currency}
                autoComplete="off"
                value={answers.destinationAmount}
                onValueChange={(destinationAmount) =>
                  change({ destinationAmount })
                }
              />
            </Field>
          )}
          {shows.arrival && (
            <div data-focus="arrival">
              <Field label={t("arrival")} error={errorOf("destinationDate")}>
                <DateField
                  value={view.destinationDate}
                  onChange={(event) =>
                    change({ destinationDate: event.target.value })
                  }
                />
              </Field>
            </div>
          )}
          {splitting && (
            <div data-focus="split">
              <SplitEditor
                total={answers.amount}
                currency={view.currency}
                parts={answers.parts!}
                categories={categoryOptions}
                showError={problems.includes("splits")}
                onChange={(parts) => change({ parts })}
                onRemove={() => change({ parts: null })}
              />
            </div>
          )}
          {shows.payee && (
            <div data-focus="payee">
              <Field
                label={view.card ? c("merchant") : l("payee")}
                error={errorOf("payee")}
              >
                <PayeeInput
                  value={view.payee}
                  onValueChange={(payee) => {
                    // Emptied by hand, the field stays until the form closes.
                    update(
                      { ...answers, payee },
                      opened.includes("payee") ? opened : [...opened, "payee"],
                    );
                  }}
                  onChoose={({ name }) =>
                    change({
                      payee: name,
                      categoryId: answers.categoryId || null,
                    })
                  }
                />
              </Field>
            </div>
          )}
          {shows.tags && (
            <fieldset data-focus="tags" className="min-w-0">
              <FieldLegend className="mb-0.5">{l("tags")}</FieldLegend>
              <div className="flex flex-wrap items-center gap-x-4">
                {tags.map((tag) => (
                  <Checkbox
                    key={tag.id}
                    checked={answers.tagIds.includes(tag.id)}
                    onChange={(event) =>
                      change({
                        tagIds: event.target.checked
                          ? [...answers.tagIds, tag.id]
                          : answers.tagIds.filter((id) => id !== tag.id),
                      })
                    }
                    label={
                      <span className="flex items-center gap-2">
                        <LabelIcon
                          icon={tag.icon ?? defaultLabelIcon(tag.type)}
                        />
                        <span className="break-words">{tag.name}</span>
                      </span>
                    }
                  />
                ))}
                <Link
                  href="/app/organization"
                  className="inline-flex min-h-11 items-center text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-6"
                >
                  {l("organization")}
                </Link>
              </div>
              {errorOf("tagIds") && (
                <FieldError>{errorOf("tagIds")}</FieldError>
              )}
            </fieldset>
          )}
          {shows.notes && (
            <div data-focus="notes">
              <Field label={l("notes")} error={errorOf("notes")}>
                <Textarea
                  maxLength={500}
                  rows={2}
                  value={answers.notes}
                  onChange={(event) => change({ notes: event.target.value })}
                />
              </Field>
            </div>
          )}
          {beforeOpening.map(({ account, nickname, opening }) => (
            <Notice key={account} tone="warning" role="status">
              {x("beforeOpening", { account: nickname, date: day(opening) })}
            </Notice>
          ))}
          {sharing && (
            <p className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-subtle/60 px-3 py-1 text-[13px] leading-5">
              {t("shareNext")}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => update(answers, opened, false)}
              >
                {t("shareUndo")}
              </Button>
            </p>
          )}
          {(waiting.length > 0 || splitChoices.length > 0) && (
            <div className="-ms-2 flex flex-wrap items-center gap-x-1 sm:gap-x-3">
              {splitChoices.length > 0 && (
                <Select
                  aria-label={t("split")}
                  className={extraButton}
                  options={splitChoices}
                  value=""
                  onValueChange={(choice) =>
                    choice === "people"
                      ? update(answers, opened, true)
                      : openExtra("split")
                  }
                  onFocus={goTo}
                  trigger={
                    <>
                      <Plus aria-hidden="true" />
                      {t("split")}
                    </>
                  }
                />
              )}
              {about.length > 0 && (
                <Button
                  variant="text"
                  size="sm"
                  className={extraSpace}
                  onClick={openAbout}
                >
                  <Plus aria-hidden="true" />
                  {about.length === 1
                    ? offered[about[0]!]
                    : t(about.includes("payee") ? "aboutAll" : "about")}
                </Button>
              )}
              {rare.length > 0 && (
                <Select
                  aria-label={t("more")}
                  className={extraButton}
                  options={rare.map((extra) => ({
                    value: extra,
                    label: offered[extra] as string,
                  }))}
                  value=""
                  onValueChange={(extra) => openExtra(extra as Extra)}
                  onFocus={goTo}
                  trigger={
                    <>
                      <Plus aria-hidden="true" />
                      {t("more")}
                    </>
                  }
                />
              )}
            </div>
          )}
          {!editing && flow && <PurchaseFlow steps={flow} today={today} />}
          <div className="empty:hidden">
            <MutationError
              error={mutation.error}
              reviewHref={
                view.card
                  ? `/app/cards/${view.card.id}`
                  : entry
                    ? `/app/transactions/${entry.id}`
                    : undefined
              }
            />
          </div>
          <FormFooter>
            <Button
              type="submit"
              className="max-sm:w-full"
              aria-busy={mutation.pending}
            >
              {mutation.pending
                ? l("saving")
                : sharing
                  ? t("saveAndShare")
                  : editing
                    ? t("save")
                    : view.card
                      ? t(
                          answers.chargeKind === "purchase"
                            ? "save_purchase"
                            : answers.chargeKind === "refund"
                              ? "save_refund"
                              : "save_charge",
                        )
                      : t(`save_${answers.kind}`)}
            </Button>
          </FormFooter>
        </fieldset>
      </form>
      {entry && confirming !== null && (
        <ConfirmDialog<{ entry: { id: string } }>
          open
          onOpenChange={(open) => {
            if (!open) setConfirming(null);
          }}
          title={x("editReconciledTitle")}
          description={x("editReconciledConfirmNote")}
          confirmLabel={x("editReconciledConfirm")}
          error={<MutationError error={mutation.error} />}
          onConfirm={async () =>
            (await mutation.send(`/api/ledger/entries/${entry.id}`, "PATCH", {
              version: entry.version,
              details: confirming,
              confirmReconciled: true,
            })) ?? false
          }
          onComplete={finish}
        />
      )}
    </>
  );
}

/** What each installment costs, to the cent: 1x of 33,34 and 2x of 33,33. */
function InstallmentPlan({ amount, count }: { amount: string; count: number }) {
  const t = useTranslations("EntryFlow");
  const groups = installmentGroups(amount, count);
  if (!groups.length) return <>{t("times", { count })}</>;
  return (
    <span className="flex min-w-0 flex-wrap gap-x-1.5 tabular-nums">
      {groups.map((group, index) => (
        <span key={group.amount}>
          {index > 0 && "+ "}
          {t("times", { count: group.count })}{" "}
          <MoneyValue value={group.amount} />
        </span>
      ))}
    </span>
  );
}
