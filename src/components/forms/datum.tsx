"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRecordDay } from "@/lib/use-day-month";
import { formatDecimal } from "@/modules/investments/components/format-decimal";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Choice } from "./choices";
import type { DataLine } from "./data-lines";
import {
  normalizeMoney,
  visibleFields,
  type Field,
  type Values,
} from "./fields";

/**
 * One datum of a form: the fields that hold it, how it is asked and how it reads. The same
 * definition is a question while creating, a line of the review and a line when it is changed later.
 */
export interface Datum {
  id: string;
  /** Answered together, in this order. The first one gives the name and the reading, by default. */
  fields: readonly Field[];
  /** Asked as a step of its own; without it, the datum waits under "Ajustar" with what it has. */
  question?: string;
  /** Starts with the usual answer: read where the answers are and asked only when opened there. */
  known?: boolean;
  /** Every way to answer is a tap in `content`, so there is no button to go on. */
  tapped?: boolean;
  help?: string;
  label?: string;
  /** How the answer reads; null when there is none. Left out, it comes from the fields. */
  show?: ReactNode | null;
  /** Options of one tap, when they carry more than the names of the field. */
  choices?: readonly Choice[];
  /** Stands as the answer until the person writes another one. */
  suggestion?: string;
  /** Answers that stop making sense when this one changes. */
  clears?: readonly string[];
  /** Takes the place of the fields in the question, for an answer no field can hold. */
  content?: (answer: {
    /** What the contract refuses, once the person tried to go on. */
    refused: readonly string[];
    change: (patch: Partial<Values>) => void;
    /** Changes and goes on at once. */
    choose: (patch: Partial<Values>) => void;
  }) => ReactNode;
  /** Values the editor of the line starts with, instead of the saved ones. */
  start?: Partial<Values>;
  /** Reading of what is being typed, below the fields. */
  extra?: (draft: Values, blocked: boolean) => ReactNode;
}

export const isAsked = (datum: Datum, values: Values) =>
  datum.question !== undefined && !datum.known && isPresent(datum, values);
export const isPresent = (datum: Datum, values: Values) =>
  !!datum.content || visibleFields(datum.fields, values).length > 0;

/** Turns data into lines, with the reading each kind of field has everywhere. */
export function useDataLines() {
  const t = useTranslations("Steps");
  const locale = useLocale();
  const day = useRecordDay();
  const read = (field: Field, values: Values): ReactNode | null => {
    const raw = values[field.name];
    const text = typeof raw === "string" ? raw.trim() : "";
    switch (field.type) {
      case "static":
        return field.text;
      case "checkbox":
        return t(raw === true ? "yes" : "no");
      case "select":
        return text
          ? field.options.find((option) => option.value === text)?.label
          : null;
      case "multi":
        return text
          ? field.options
              .filter((option) => text.split("|").includes(option.value))
              .map((option) => option.label)
              .join(", ")
          : null;
      case "money":
      case "signed-money":
        return text ? (
          <MoneyValue
            value={normalizeMoney(text)}
            currency={field.currency ?? "BRL"}
          />
        ) : null;
      case "decimal": {
        if (!text) return null;
        const exact = normalizeMoney(text);
        if (!/^-?\d+(\.\d+)?$/.test(exact)) return text;
        return field.currency ? (
          <MoneyValue value={exact} currency={field.currency} />
        ) : (
          formatDecimal(exact, locale)
        );
      }
      case "date":
        return text ? day(text) : null;
      case "month":
        return text
          ? new Intl.DateTimeFormat(locale, {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            }).format(new Date(`${text}-15T12:00:00Z`))
          : null;
      default:
        return text || null;
    }
  };
  const show = (datum: Datum, values: Values) =>
    datum.show !== undefined
      ? datum.show
      : read(visibleFields(datum.fields, values)[0]!, values);
  const label = (datum: Datum) => datum.label ?? datum.fields[0]!.label;
  const lines = (data: readonly Datum[], values: Values): DataLine[] =>
    data
      .filter((datum) => visibleFields(datum.fields, values).length > 0)
      .map((datum) => {
        const fixed = visibleFields(datum.fields, values).every(
          (field) => field.type === "static",
        );
        return {
          id: datum.id,
          label: label(datum),
          show: show(datum, values),
          fields: fixed ? undefined : datum.fields,
          help: fixed ? datum.fields[0]!.hint : undefined,
          start: datum.start,
          extra: datum.extra,
        };
      });
  return { label, show, lines };
}
