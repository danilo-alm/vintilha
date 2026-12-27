import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  candidatesFor,
  type ImportAnswers,
  type ImportQuestion,
} from "./read-models/connect-flow";

/** One question about what the bank sent, and the answer it gives. Draws nothing. */
export function useImportQuestion(
  { resource }: ImportQuestion,
  answers: ImportAnswers,
  onAnswer: (answers: ImportAnswers) => void,
) {
  const t = useTranslations("Connections");
  const { externalId, kind } = resource;
  const [days, setDays] = useState<{ closingDay?: number; dueDay?: number }>(
    answers.days[externalId] ?? {},
  );
  const [field, setField] = useState<"closingDay" | "dueDay">("closingDay");
  /** The value of "it is another one". */
  const another = "";
  const given = answers.known[externalId];
  const { closingDay, dueDay } = days;
  return {
    name:
      kind === "investment"
        ? t("count_investment", { count: resource.count ?? 1 })
        : resource.name,
    chosen: given === undefined ? undefined : (given ?? another),
    choices: [
      ...candidatesFor(resource, answers).map(({ id, nickname }) => ({
        value: id,
        label: t("yesItIs", { name: nickname }),
        note: t("yesItIsNote"),
      })),
      {
        value: another,
        label: t(`noAnother_${kind}`),
        note: t(`noAnotherNote_${kind}`),
      },
    ],
    choose: (value: string) =>
      onAnswer({
        ...answers,
        known: { ...answers.known, [externalId]: value || null },
      }),
    days,
    field,
    setField,
    setDay: (which: "closingDay" | "dueDay", day?: number) =>
      setDays((known) => ({ ...known, [which]: day })),
    /** The due day is asked right after the closing one. */
    chooseDay(day: number) {
      setDays({ ...days, [field]: day });
      if (field === "closingDay" && !dueDay) setField("dueDay");
    },
    submitDays:
      closingDay && dueDay
        ? () =>
            onAnswer({
              ...answers,
              days: { ...answers.days, [externalId]: { closingDay, dueDay } },
            })
        : null,
  };
}
