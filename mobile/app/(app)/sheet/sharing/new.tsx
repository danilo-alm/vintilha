import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { useSharingPage } from "@/lib/entity-selectors";
import {
  isSplit,
  ownerKey,
  sharingAnswers,
  sharingDetailsOf,
  sharingProblems,
  splitReading,
} from "@/modules/sharing/read-models/sharing-answers";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  Segmented,
  SelectField,
  TextField,
} from "~/forms/fields";
import { PendingSheet, StaticField, useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { usePersonName, useSharingDay } from "~/sharing/parts";
import { SplitPeople, Suggestions } from "~/sharing/split-people";
import { useMoney } from "~/ui/text";

type Page = NonNullable<ReturnType<typeof useSharingPage>["data"]>;

/** An expense that was split or an amount between two people. `split` is an expense already known. */
export default function NewSharing() {
  const { split, kind } = useLocalSearchParams<{
    split?: string;
    kind?: string;
  }>();
  const t = useTranslations("Sharing");
  const { data } = useSharingPage(null, split || null);
  return data ? (
    <Form page={data} kind={kind === "obligation" ? kind : "split"} />
  ) : (
    <PendingSheet title={t("new")} />
  );
}

function Form({ page, kind }: { page: Page; kind: string }) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const money = useMoney();
  const day = useSharingDay();
  const name = usePersonName();
  const { pending, error, create } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  // Once saved, the expense is linked and is no longer offered.
  const [{ start, entries, people }] = useState(page);
  const { values, set, refused, bad, ready } = useAnswers(
    () => ({
      ...sharingAnswers(page.today),
      kind,
      payer: ownerKey,
      direction: "receive",
      ...(start && {
        entryId: start.entryId ?? "",
        date: start.date,
        total: start.total,
        splitDescription: start.description,
      }),
    }),
    sharingProblems,
  );
  const split = isSplit(values);
  const save = async () => {
    if (!ready()) return;
    const saved = await create(
      split ? "/api/sharing" : "/api/sharing/obligations",
      sharingDetailsOf(values, requestId),
      requestId,
    );
    if (saved) router.back();
  };
  const receives = values.direction === "receive";
  return (
    <Sheet
      title={t("new")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      {!start && (
        <Segmented
          label={t("recordType")}
          value={values.kind}
          onChange={(next) => set({ kind: next })}
          options={[
            { value: "split", label: t("splitBadge") },
            { value: "obligation", label: t("obligationBadge") },
          ]}
        />
      )}
      {split ? (
        <>
          {!values.entryId && (
            <BigMoney
              label={t("totalField")}
              value={values.total}
              onChange={(total) => set({ total })}
              error={bad("total", t("amountInvalid"))}
            />
          )}
          <FieldGroup note={values.entryId ? t("totalLinked") : undefined}>
            {!!values.entryId && (
              <StaticField label={t("totalField")}>
                {money(values.total)}
              </StaticField>
            )}
            <TextField
              label={t("description")}
              maxLength={160}
              value={values.splitDescription}
              onChangeText={(splitDescription) => set({ splitDescription })}
              error={bad("splitDescription", t("invalidField"))}
            />
            <DateField
              label={t("date")}
              value={values.date}
              onChange={(date) => set({ date })}
              error={bad("date", t("invalidField"))}
            />
            {!start && entries.length > 0 && (
              <SelectField
                label={t("linkedEntry")}
                value={values.entryId || null}
                options={[
                  { value: "", label: t("linkNone") },
                  ...entries.map((entry) => ({
                    value: entry.id,
                    label: entry.description,
                    note: `${day(entry.date)} · ${money(entry.amount)}`,
                  })),
                ]}
                onChange={(entryId) => {
                  const entry = entries.find((item) => item.id === entryId);
                  set({
                    entryId,
                    ...(entry && {
                      total: entry.amount,
                      date: entry.date,
                      ...(!values.splitDescription.trim() && {
                        splitDescription: entry.description,
                      }),
                    }),
                  });
                }}
              />
            )}
          </FieldGroup>
          <SplitPeople
            values={values}
            people={people}
            refused={refused.includes("people")}
            onChange={set}
          />
          <FieldGroup note={t("newNote")}>
            <SelectField
              label={t("paidBy")}
              value={values.payer}
              options={splitReading(values).rows.map((row, index) => ({
                value: row.key,
                label:
                  row.key === ownerKey
                    ? t("you")
                    : row.person.trim() || t("personNameOf", { number: index }),
              }))}
              onChange={(payer) => set({ payer })}
            />
          </FieldGroup>
        </>
      ) : (
        <>
          <Segmented
            label={t("obligationDirection")}
            value={values.direction}
            onChange={(direction) => set({ direction })}
            options={[
              { value: "receive", label: t("willReceive") },
              { value: "pay", label: t("willPay") },
            ]}
          />
          <BigMoney
            label={t("amountLabel")}
            value={values.amount}
            onChange={(amount) => set({ amount })}
            error={bad("amount", t("amountInvalid"))}
          />
          <FieldGroup
            title={t(receives ? "whoOwesYou" : "whoYouOwe")}
            note={t("obligationNote")}
          >
            <TextField
              label={t("person")}
              placeholder={t("personName")}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={80}
              value={values.person}
              onChangeText={(person) => set({ person })}
              error={bad("person", t("personMissing"))}
            />
            <TextField
              label={t("description")}
              maxLength={160}
              value={values.description}
              onChangeText={(description) => set({ description })}
              error={bad("description", t("invalidField"))}
            />
            <DateField
              label={t("date")}
              value={values.date}
              onChange={(date) => set({ date })}
              error={bad("date", t("invalidField"))}
            />
          </FieldGroup>
          {!values.person.trim() && (
            <Suggestions
              people={people.map(name)}
              onChoose={(person) => set({ person })}
            />
          )}
        </>
      )}
    </Sheet>
  );
}
