import { useState } from "react";
import { Alert, View } from "react-native";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useFormatter, useTranslations } from "use-intl";
import { CardsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import {
  useLedgerSupport,
  useMovementSupport,
  useOpeningDates,
  usePayeeSuggestions,
} from "@/lib/entity-selectors";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";
import { useEntityStore } from "@/lib/private-query-client";
import { usePeriod } from "@/lib/use-day-month";
import type { EntryView } from "@/modules/transactions/domain/ledger";
import {
  cycleChoices,
  describedAs,
  entryAnswers,
  installmentGroups,
  maxInstallments,
  movementProblems,
  movementView,
  newMovement,
  placedAt,
  purchaseSteps,
  type MovementAnswers,
  type MovementContext,
  type UsualPlaces,
} from "@/modules/transactions/read-models/movement-answers";
import {
  endsBeforeOpening,
  extrasOf,
  movementCategories,
  movementWrite,
  withExtra,
  withInstallments,
  withKind,
  type MovementExtra,
} from "@/modules/transactions/read-models/movement-form";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  FieldRow,
  MoneyField,
  Segmented,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import type { Option } from "~/forms/options";
import { Sheet } from "~/forms/sheet";
import { InstitutionMark, Sign } from "~/ui/icon";
import { Notice } from "~/ui/layout";
import { useMoney } from "~/ui/text";
import { NameField } from "./name-field";
import { Chip, labelMark } from "./pieces";
import { PurchaseFlow } from "./purchase-flow";
import { SplitFields } from "./split-fields";

type Support = NonNullable<ReturnType<typeof useLedgerSupport>["data"]>;
type RecordedEntry = Parameters<typeof entryAnswers>[0] &
  Pick<EntryView, "id" | "version"> & { reconciliationId?: unknown };
interface Draft {
  answers: MovementAnswers;
  opened: MovementExtra[];
  requestId: string;
}

const quickKinds = ["expense", "income", "transfer"] as const;
const otherKinds = ["adjustment", "reimbursement"] as const;

/**
 * Adding or correcting a movement in one sheet: how much, what it was and where. Accounts and cards
 * answer the same question; everything else follows what is already known, or waits at the end.
 */
export function MovementForm({
  accounts,
  labels,
  today,
  entry,
  initialPlaceId = "",
  initialKind = "expense",
}: Pick<Support, "accounts" | "labels"> & {
  today: string;
  /** Correcting a record instead of adding one. */
  entry?: RecordedEntry;
  initialPlaceId?: string;
  initialKind?: MovementAnswers["kind"];
}) {
  const t = useTranslations("EntryFlow");
  const l = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const c = useTranslations("Cards");
  const steps = useTranslations("Steps");
  const common = useTranslations("Common");
  const format = useFormatter();
  const { day } = usePeriod();
  const money = useMoney();
  const router = useRouter();
  const store = useEntityStore();
  const write = useWrite();
  const support = useMovementSupport();
  const payees = usePayeeSuggestions();
  const openings = useOpeningDates();

  const draftName = `movement:${initialPlaceId}:${initialKind}`;
  const fresh = (): Draft => ({
    answers: entry
      ? entryAnswers(entry)
      : newMovement(today, { kind: initialKind, placeId: initialPlaceId }),
    opened: [],
    requestId: crypto.randomUUID(),
  });
  const [kept] = useState(() =>
    entry ? undefined : readDraft<Draft>(store, draftName),
  );
  const [draft, setDraft] = useState<Draft>(() => kept ?? fresh());
  const [resumed, setResumed] = useState(!!kept);
  const [touched, setTouched] = useState(!!kept);
  // The usual place is settled before the first answer: it never changes under the person.
  const [usual, setUsual] = useState<UsualPlaces | null>(support.usual);
  if (!touched && usual !== support.usual) setUsual(support.usual);
  const [tried, setTried] = useState(false);

  const { answers, opened } = draft;
  const { categories, categoryIds, incomeCategoryIds } =
    movementCategories(labels);
  const context: MovementContext = {
    accounts,
    cards: entry ? [] : support.cards,
    usual,
    suggestions: support.suggestions,
    rules: support.rules,
    categoryIds,
    incomeCategoryIds,
    nameTransfer: (account) =>
      t("transferName", { account }).slice(0, 160).trim(),
  };
  const view = movementView(answers, context);
  const problems = tried ? movementProblems(answers, context) : [];
  const update = (next: MovementAnswers, shown = opened) => {
    const changed = { ...draft, answers: next, opened: shown };
    setTouched(true);
    setDraft(changed);
    if (entry) return;
    if (next.amount || next.description || next.notes)
      keepDraft(store, draftName, changed);
    else dropDraft(store, draftName);
  };
  const change = (patch: Partial<MovementAnswers>) =>
    update({ ...answers, ...patch });
  const open = (...extras: MovementExtra[]) => {
    // What was just opened is not wrong yet.
    setTried(false);
    update(
      extras.reduce(
        (next, extra) =>
          withExtra(next, view, extra, () => crypto.randomUUID()),
        answers,
      ),
      [...opened, ...extras],
    );
  };
  const { shows, waiting } = extrasOf(answers, view, opened, !!entry);
  const payeeInSight = !view.transfer && !view.refund;
  const about = waiting.filter(
    (extra) =>
      extra === "tags" ||
      extra === "notes" ||
      (extra === "payee" && !payeeInSight),
  );
  const names = {
    split: x("splitTitle"),
    arrival: t("addArrival"),
    record: t("oneInstallment"),
  };
  const rare = waiting.filter(
    (extra): extra is keyof typeof names => extra in names,
  );

  const errorOf = (field: string) =>
    !problems.includes(field)
      ? null
      : field === "installments" || field === "cycle"
        ? t(`error_${field}`)
        : field === "placeId"
          ? x("error_accountId")
          : field === "destinationId"
            ? x("error_destinationAccountId")
            : x(`error_${field as "amount"}`);

  const accountOptions: Option[] = accounts.map((account) => ({
    value: account.id,
    label: account.nickname,
    note: account.archived ? l("archived") : undefined,
    mark: (
      <InstitutionMark
        size={24}
        institutionId={account.institutionId}
        type={account.type}
      />
    ),
  }));
  const cardOptions: Option[] =
    answers.kind === "expense" && !entry
      ? support.cards.map((card) => ({
          value: card.id,
          label: card.nickname,
          note: t("card"),
          mark: (
            <InstitutionMark
              size={24}
              institutionId={card.institutionId}
              icon={CardsIcon}
            />
          ),
        }))
      : [];
  const categoryOptions: Option[] = [
    { value: "", label: l("uncategorized"), mark: labelMark() },
    ...categories.map((label) => ({
      value: label.id,
      label: label.path,
      mark: labelMark(label),
    })),
  ];
  const tags = labels.filter(({ type }) => type === "tag");
  const statementName = (cycle: string) =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const alone = view.installmentNumber !== null;
  const several = view.planned && view.installments > 1;
  const plan =
    several && !alone
      ? installmentGroups(answers.amount, view.installments)
          .map(
            (group) =>
              `${t("times", { count: group.count })} ${money(group.amount)}`,
          )
          .join(" + ")
      : "";
  const flow = entry ? null : purchaseSteps(answers, context);

  const send = async (confirmReconciled = false) => {
    const { url, method, body } = movementWrite(
      answers,
      context,
      draft.requestId,
      entry,
    );
    const result = await write.send(url, method, {
      ...body,
      ...(confirmReconciled ? { confirmReconciled } : {}),
    });
    if (!result) return;
    dropDraft(store, draftName);
    router.back();
  };
  const save = () => {
    if (movementProblems(answers, context).length) {
      setTried(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (!entry?.reconciliationId) return void send();
    // A conciliated record only changes after the person confirms it.
    Alert.alert(x("editReconciledTitle"), x("editReconciledConfirmNote"), [
      { text: common("cancel"), style: "cancel" },
      { text: x("editReconciledConfirm"), onPress: () => void send(true) },
    ]);
  };
  const setKind = (kind: MovementAnswers["kind"]) => {
    setTried(false);
    update(withKind(answers, kind));
  };

  return (
    <Sheet
      title={l(entry ? "edit" : "new")}
      onSave={save}
      saving={write.pending}
      error={write.error}
    >
      {resumed && (
        <Notice
          tone="info"
          action={{
            title: steps("restart"),
            onPress: () => {
              dropDraft(store, draftName);
              setDraft(fresh());
              setResumed(false);
              setTouched(false);
              setTried(false);
            },
          }}
        >
          {steps("resumed")}
        </Notice>
      )}
      {!!entry?.reconciliationId && (
        <Notice tone="warning">{x("editReconciledNote")}</Notice>
      )}
      <View>
        {!entry && (
          <Segmented
            label={t("kindLegend")}
            value={quickKinds.find((kind) => kind === answers.kind) ?? "other"}
            onChange={(kind) =>
              setKind(kind === "other" ? otherKinds[0] : kind)
            }
            options={[...quickKinds, "other" as const].map((kind) => ({
              value: kind,
              label: t(kind),
            }))}
          />
        )}
        <BigMoney
          label={t(alone ? "installmentAmount" : "amount")}
          currency={view.currency}
          value={answers.amount}
          onChange={(amount) => change({ amount })}
          error={errorOf("amount")}
          autoFocus={!entry && !resumed}
        />
      </View>
      <FieldGroup>
        {view.directed && !entry && (
          <SelectField
            label={l("kind")}
            value={answers.kind}
            onChange={(kind) => setKind(kind as MovementAnswers["kind"])}
            options={otherKinds.map((kind) => ({
              value: kind,
              label: l(`kindOne_${kind}`),
            }))}
          />
        )}
        {view.directed && (
          <SelectField
            label={l("direction")}
            value={answers.direction}
            onChange={(direction) =>
              change({ direction: direction as "in" | "out" })
            }
            options={[
              { value: "in", label: x("directionIn") },
              { value: "out", label: x("directionOut") },
            ]}
          />
        )}
        {view.transfer || view.directed ? (
          <TextField
            label={l("description")}
            value={answers.description}
            onChangeText={(description) => change({ description })}
            maxLength={160}
            returnKeyType="done"
            placeholder={view.transfer ? view.description : undefined}
            error={errorOf("description")}
          />
        ) : (
          <NameField
            label={l("description")}
            known={support.suggestions}
            value={answers.description}
            onChange={(description) => change({ description })}
            onChoose={(known) => update(describedAs(answers, known))}
            maxLength={160}
            error={errorOf("description")}
          />
        )}
        <SelectField
          label={t(`place_${answers.kind}`)}
          value={view.placeId}
          options={[...accountOptions, ...cardOptions]}
          onChange={(id) => update(placedAt(answers, context, "placeId", id))}
          error={errorOf("placeId")}
        />
        {view.transfer && (
          <SelectField
            label={t("destination")}
            value={view.destination?.id ?? ""}
            options={accountOptions}
            onChange={(id) =>
              update(placedAt(answers, context, "destinationId", id))
            }
            error={errorOf("destinationId")}
          />
        )}
        {view.crossCurrency && (
          <MoneyField
            label={l("destinationAmount")}
            currency={view.destination!.currency}
            value={answers.destinationAmount}
            onChange={(destinationAmount) => change({ destinationAmount })}
            error={errorOf("destinationAmount")}
          />
        )}
        {view.categorized && !shows.split && (
          <SelectField
            label={l("categoryId")}
            value={view.categoryId}
            options={categoryOptions}
            onChange={(categoryId) => change({ categoryId })}
            error={errorOf("categoryId")}
          />
        )}
        <DateField
          label={l("date")}
          value={answers.date}
          onChange={(date) => change({ date })}
          error={errorOf("date")}
        />
        {shows.arrival && (
          <DateField
            label={t("arrival")}
            value={view.destinationDate}
            onChange={(destinationDate) => change({ destinationDate })}
            error={errorOf("destinationDate")}
          />
        )}
        {(payeeInSight || shows.payee) && (
          <NameField
            label={view.card ? c("merchant") : l("payee")}
            known={payees}
            value={view.payee}
            onChange={(payee) => change({ payee })}
            onChoose={({ name }) =>
              change({ payee: name, categoryId: answers.categoryId || null })
            }
            maxLength={120}
            error={errorOf("payee")}
          />
        )}
        {!view.card && (
          <SwitchField
            label={l("pending")}
            value={answers.status === "pending"}
            onChange={(on) => change({ status: on ? "pending" : "posted" })}
          />
        )}
      </FieldGroup>
      {view.card && (
        <FieldGroup note={plan || undefined}>
          <SelectField
            label={t("installments")}
            value={String(view.installments)}
            onChange={(count) =>
              update(withInstallments(answers, view, Number(count)))
            }
            options={Array.from({ length: maxInstallments }, (_, index) => ({
              value: String(index + 1),
              label: index ? t("times", { count: index + 1 }) : t("inFull"),
            }))}
            error={errorOf("installments")}
          />
          {alone && (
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
            ).map((cycle) => ({ value: cycle, label: statementName(cycle) }))}
            error={errorOf("cycle")}
          />
        </FieldGroup>
      )}
      {flow && <PurchaseFlow steps={flow} today={today} />}
      {endsBeforeOpening(answers, view, accounts, openings).map(
        ({ account, nickname, opening }) => (
          <Notice key={account} tone="warning">
            {x("beforeOpening", { account: nickname, date: day(opening) })}
          </Notice>
        ),
      )}
      {shows.split && (
        <SplitFields
          total={answers.amount}
          currency={view.currency}
          parts={answers.parts!}
          categories={categoryOptions}
          showError={problems.includes("splits")}
          onChange={(parts) => change({ parts })}
          onRemove={() => change({ parts: null })}
        />
      )}
      {(shows.tags || shows.notes) && (
        <FieldGroup>
          {shows.tags && tags.length > 0 && (
            <FieldRow label={l("tags")} stacked error={errorOf("tagIds")}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {tags.map((tag) => {
                  const on = answers.tagIds.includes(tag.id);
                  return (
                    <Chip
                      key={tag.id}
                      title={tag.name}
                      on={on}
                      onPress={() =>
                        change({
                          tagIds: on
                            ? answers.tagIds.filter((id) => id !== tag.id)
                            : [...answers.tagIds, tag.id],
                        })
                      }
                    />
                  );
                })}
              </View>
            </FieldRow>
          )}
          {shows.notes && (
            <TextField
              label={l("notes")}
              multiline
              maxLength={500}
              value={answers.notes}
              onChangeText={(notes) => change({ notes })}
              error={errorOf("notes")}
            />
          )}
        </FieldGroup>
      )}
      {(about.length > 0 || rare.length > 0) && (
        <FieldGroup title={t("more")}>
          {about.length > 0 && (
            <More
              label={
                about.length === 1
                  ? l(about[0] as "payee" | "tags" | "notes")
                  : t(about.includes("payee") ? "aboutAll" : "about")
              }
              onPress={() => open(...about)}
            />
          )}
          {rare.map((extra) => (
            <More
              key={extra}
              label={names[extra]}
              onPress={() => open(extra)}
            />
          ))}
        </FieldGroup>
      )}
      <View style={{ height: spacing[4] }} />
    </Sheet>
  );
}

function More({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <FieldRow label={label} onPress={onPress}>
      <Sign
        name={{ ios: "plus", android: "add" }}
        tone="primary"
        weight="semibold"
      />
    </FieldRow>
  );
}
