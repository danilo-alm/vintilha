import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { usePlanningPage } from "@/lib/entity-selectors";
import { intervalLimit } from "@/modules/planning/contracts/validation";
import { useFirstDate } from "@/modules/planning/components/first-date";
import {
  recurrenceUnits,
  type RecurrenceDetails,
  type RecurrenceUnit,
} from "@/modules/planning/domain/recurrence";
import {
  recurrenceAnswers,
  recurrenceDetailsOf,
  recurrenceProblems,
  seriesAccounts,
  usualCadences,
} from "@/modules/planning/read-models/recurrence-answers";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  Segmented,
  SelectField,
  SwitchField,
  TextField,
} from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { StateDot } from "~/ui/charts";
import { Text } from "~/ui/text";
import { accountOption, categoryOptions } from "./parts";

type Agenda = NonNullable<ReturnType<typeof usePlanningPage<"agenda">>["data"]>;
export type Series = Agenda["recurrences"][number]["recurrence"];

/**
 * A bill or income that repeats. The one that exists changes in place ("edit") or from a date on,
 * leaving the past as it was ("future").
 */
export function RecurrenceForm({
  data,
  recurrence,
  prefill,
  mode,
  head,
  foot,
}: {
  data: Pick<Agenda, "accounts" | "categories" | "today">;
  recurrence?: Series;
  prefill?: Partial<RecurrenceDetails>;
  mode: "create" | "edit" | "future";
  head?: ReactNode;
  foot?: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("Recurrence");
  const p = useTranslations("Plans");
  const router = useRouter();
  const firstDate = useFirstDate();
  const { pending, error, send, create } = useWrite();
  const { today, categories } = data;
  const own = data.accounts.find(({ id }) => id === recurrence?.accountId);
  const open = seriesAccounts(data.accounts);
  // The account of an existing series stays, even archived.
  const accounts = own && !open.includes(own) ? [own, ...open] : open;
  const [requestId] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState(() => {
    const start = recurrenceAnswers(
      { today, accountId: accounts.length === 1 ? accounts[0]!.id : "" },
      recurrence ? { ...recurrence, ...prefill } : prefill,
    );
    // The calendar always has a day in it.
    return { ...start, startDate: start.startDate || today };
  });
  const [refused, setRefused] = useState(false);
  const cadence = `${values.interval}-${values.unit}`;
  const [other, setOther] = useState(!usualCadences.includes(cadence));
  const change = (patch: Partial<typeof values>) =>
    setValues((before) => ({ ...before, ...patch }));
  const problems = recurrenceProblems(values);
  const wrong = (field: string) => refused && problems.includes(field);
  const income = values.kind === "income";
  const details = recurrenceDetailsOf(values, recurrence?.active);
  const first = problems.length
    ? null
    : firstDate(
        details,
        mode === "future" ? values.from : today,
        mode !== "create",
      );
  const save = async () => {
    if (problems.length) return setRefused(true);
    const url = "/api/planning/recurrences";
    const saved = !recurrence
      ? await create(url, details, requestId)
      : await send(
          `${url}/${recurrence.id}`,
          "PATCH",
          mode === "future"
            ? {
                action: "changeFuture",
                version: recurrence.version,
                from: values.from,
                details,
              }
            : { action: "edit", version: recurrence.version, details },
        );
    if (saved) router.back();
  };
  return (
    <Sheet
      title={recurrence?.name ?? t("newRecurrence")}
      onSave={() => void save()}
      saving={pending}
      error={error}
    >
      {head}
      {mode === "future" && (
        <FieldGroup note={t("changeFromHint")}>
          <DateField
            label={t("changeFrom")}
            value={values.from}
            onChange={(from) => change({ from })}
          />
        </FieldGroup>
      )}
      <Segmented
        label={x("kindQuestion")}
        options={(["expense", "income"] as const).map((kind) => ({
          value: kind,
          label: x(`kind_${kind}`),
        }))}
        value={values.kind as "expense" | "income"}
        onChange={(kind) => change({ kind })}
      />
      <View style={{ gap: spacing[2] }}>
        <BigMoney
          label={t("amount")}
          value={values.amount}
          autoFocus={mode === "create" && !prefill}
          onChange={(amount) => change({ amount })}
          error={wrong("amount") ? x("amountError") : null}
        />
        <Segmented
          label={p("theAmount")}
          options={[
            { value: "fixed", label: p("alwaysThis") },
            { value: "estimated", label: p("anEstimate") },
          ]}
          value={values.amountType as "fixed" | "estimated"}
          onChange={(amountType) => change({ amountType })}
        />
      </View>
      <FieldGroup>
        <TextField
          label={x("nameLine")}
          placeholder={x(income ? "nameQuestion_income" : "nameQuestion")}
          maxLength={80}
          autoComplete="off"
          value={values.name}
          onChangeText={(name) => change({ name })}
          error={wrong("name") ? x("nameError") : null}
        />
        <SelectField
          label={x("accountLine")}
          options={accounts.map(accountOption)}
          value={values.accountId}
          placeholder={x("noAccount")}
          onChange={(accountId) => change({ accountId })}
          error={wrong("accountId") ? x("accountError") : null}
        />
        {!income && (
          <SelectField
            label={t("category")}
            options={[
              { value: "", label: t("none") },
              ...categoryOptions(categories),
            ]}
            value={values.categoryId}
            onChange={(categoryId) => change({ categoryId })}
          />
        )}
      </FieldGroup>
      <FieldGroup note={t("startDateHint")}>
        <SelectField
          label={x("cadenceLine")}
          options={[
            ...usualCadences.map((value) => {
              const [count, unit] = value.split("-") as [
                string,
                RecurrenceUnit,
              ];
              return {
                value,
                label: t("every", { unit, interval: Number(count) }),
              };
            }),
            { value: "other", label: x("otherCadence") },
          ]}
          value={other ? "other" : cadence}
          onChange={(value) => {
            setOther(value === "other");
            if (value === "other") return;
            const [interval, unit] = value.split("-") as [string, string];
            change({ interval, unit });
          }}
        />
        {other && (
          <>
            <TextField
              label={t("interval")}
              keyboardType="number-pad"
              maxLength={3}
              value={values.interval}
              onChangeText={(interval) => change({ interval })}
              error={
                wrong("interval")
                  ? x("intervalError", {
                      max: intervalLimit[values.unit as RecurrenceUnit],
                    })
                  : null
              }
            />
            <SelectField
              label={t("unit")}
              options={recurrenceUnits.map((unit) => ({
                value: unit,
                label: t(`unit_${unit}`),
              }))}
              value={values.unit}
              onChange={(unit) => change({ unit })}
            />
          </>
        )}
        <DateField
          label={t("startDate")}
          value={values.startDate}
          onChange={(startDate) => change({ startDate })}
          error={wrong("startDate") ? x("startError") : null}
        />
        <SwitchField
          label={p("endsOn")}
          value={!!values.endDate}
          onChange={(ends) =>
            change({
              endDate: !ends
                ? ""
                : values.startDate > today
                  ? values.startDate
                  : today,
            })
          }
        />
        {!!values.endDate && (
          <DateField
            label={t("until")}
            value={values.endDate}
            onChange={(endDate) => change({ endDate })}
            error={wrong("endDate") ? x("endError") : null}
          />
        )}
      </FieldGroup>
      {first && (
        <View
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingHorizontal: spacing[4],
          }}
        >
          <StateDot state="plan" />
          <Text style={{ flex: 1 }}>{first}</Text>
        </View>
      )}
      {foot}
    </Sheet>
  );
}
