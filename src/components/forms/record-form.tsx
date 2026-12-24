"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  MutationError,
  type MutationFailure,
} from "@/modules/transactions/components/mutation";
import { DataLines, LineSaved } from "./data-lines";
import { useDataLines, type Datum } from "./datum";
import type { Values } from "./fields";
import { QuestionForm } from "./question-form";
import { useRecordEdit } from "./use-record-edit";

type Asked = ComponentProps<typeof QuestionForm>;
type Shared<R> = {
  /** Which kind of record; with its id, names the draft. */
  name: string;
  /** The collection; each record answers under its id. */
  url: string;
  /** Name of the record in the answer of the server. */
  recordKey: string;
  /** The record as answers, or how a new one starts. */
  answers: (record?: R) => Values;
  /** Every datum, in order. `record` is there when one is being changed. */
  data: (values: Values, record?: R) => readonly Datum[];
  /** What the server receives, for one more record or for one that exists. */
  details: (values: Values, record?: R) => object;
  /** Names of the answers the contract refuses. */
  problems: (values: Values, record?: R) => readonly string[];
  message?: (field: string, values: Values) => string | undefined;
  failure?: (failure: MutationFailure, values: Values) => string | null;
  /** Body of a change, when the route does not take the usual `action: "edit"`. */
  change?: object;
  summary?: Asked["summary"];
  submitLabel: string;
  savedLabel: string | ((result: unknown) => string);
  reviewHref: string;
  redirectTo?: Asked["redirectTo"];
  onSaved?: () => void;
  /** Below the lines of a record that exists, such as deleting it. */
  footer?: ReactNode;
};

/**
 * Registers a kind of record one question at a time, and changes one that exists one datum at a
 * time, from the same definition.
 */
export function RecordForm<R extends { id: string; version: number }>({
  record,
  ...props
}: Shared<R> & { record?: R }) {
  if (record) return <RecordLines record={record} {...props} />;
  const { data, details, problems, url, answers } = props;
  return (
    <QuestionForm
      {...props}
      initial={answers()}
      data={(values) => data(values)}
      endpoint={url}
      build={(values) => details(values)}
      problems={(values) => problems(values)}
    />
  );
}

function RecordLines<R extends { id: string; version: number }>({
  record,
  name,
  url,
  recordKey,
  answers,
  data,
  details,
  problems,
  message,
  failure,
  change,
  savedLabel,
  reviewHref,
  footer,
}: Shared<R> & { record: R }) {
  const t = useTranslations("Steps");
  const reading = useDataLines();
  const { current, confirmed, answer, pending, error, save } = useRecordEdit(
    record,
    `${url}/${record.id}`,
    recordKey,
  );
  const values = answers(current);
  // What is being typed in a line: its fields may depend on it.
  const [draft, setDraft] = useState<Values | null>(null);
  return (
    <div className="@container">
      <DataLines
        id={`${name}-${record.id}`}
        saves
        lines={reading.lines(data(draft ?? values, current), values)}
        values={values}
        problems={(candidate) => problems(candidate, current)}
        message={(field, candidate) =>
          message?.(field, candidate) ?? t("checkField")
        }
        action={t("save")}
        pending={pending}
        onDraft={setDraft}
        onSave={(candidate) => save(details(candidate, current), change)}
      />
      <div className="mt-3">
        <LineSaved>
          {confirmed
            ? typeof savedLabel === "string"
              ? savedLabel
              : savedLabel(answer)
            : null}
        </LineSaved>
        <MutationError
          error={error}
          reviewHref={reviewHref}
          message={error ? failure?.(error, values) : null}
        />
        {footer}
      </div>
    </div>
  );
}
