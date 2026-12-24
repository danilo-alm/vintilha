"use client";
import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { TableFrame } from "@/components/ui/table-frame";
import { cn } from "@/lib/utils";
import { csvTable, parseCsv } from "../domain/parsers";
import {
  dateExample,
  dateFormats,
  delimiters,
  looksLikeAmount,
  readingCheck,
  suggestConfig,
  type Delimiter,
  type Field,
  type MappingConfig,
  type TargetKind,
} from "../read-models/csv-mapping";
import { Field as FormField } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented-control";

const sampleSize = 5;
const headerChoices = 15;

function Choice({
  id,
  label,
  options,
  value,
  onChange,
  placeholder,
  invalid,
}: {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <FormField id={id} label={label}>
      <Select
        options={options}
        value={value}
        onValueChange={onChange}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
      />
    </FormField>
  );
}

export function MappingStep({
  content,
  kind,
  config,
  onConfig,
  reused,
}: {
  content: string;
  kind: TargetKind;
  config: MappingConfig;
  onConfig: (config: MappingConfig) => void;
  /** The choices came from an earlier file of this destination. */
  reused: boolean;
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const rows = useMemo(
    () => parseCsv(content, config.delimiter),
    [content, config.delimiter],
  );
  const check = useMemo(
    () => readingCheck(content, config, kind),
    [content, config, kind],
  );
  const example = dateExample(rows, config);
  const { header, data } = csvTable(rows, config);
  const sample = data.slice(0, sampleSize);
  const width = Math.max(
    0,
    ...[header ?? [], ...data.slice(0, 50)].map((row) => row.length),
  );
  /** With privacy on, money in the file stays hidden too, here and in the column choices. */
  const shown = (cell: string) =>
    hidden && looksLikeAmount(cell) ? "••••" : cell;
  const columnName = (column: number) => {
    const name = header?.[column]?.trim();
    if (name) return name;
    const example = sample[0]?.[column]?.trim();
    const base = t("columnNumber", { number: column + 1 });
    return example ? `${base} · ${shown(example).slice(0, 24)}` : base;
  };
  const columnOptions = Array.from({ length: width }, (_, column) => ({
    value: String(column),
    label: columnName(column),
  }));
  const single = config.mode === "amount";
  const fields: { field: Field; required: boolean }[] =
    kind === "operations"
      ? [
          { field: "date", required: true },
          { field: "ticker", required: true },
          { field: "type", required: true },
          { field: "quantity", required: true },
          { field: "price", required: true },
          { field: "costs", required: false },
        ]
      : [
          { field: "date", required: true },
          { field: "description", required: true },
          ...(single
            ? [{ field: "amount" as const, required: true }]
            : [
                { field: "debit" as const, required: true },
                { field: "credit" as const, required: true },
              ]),
          { field: "payee", required: false },
          { field: "externalId", required: false },
        ];
  const assigned = (column: number) =>
    fields.filter(({ field }) => config.columns[field] === column);
  const setColumn = (field: Field, value: string) =>
    onConfig({
      ...config,
      columns: {
        ...config.columns,
        [field]: value === "" ? null : Number(value),
      },
    });
  const none = t("columnNone");
  const headerOptions = [
    { value: "none", label: t("headerNone") },
    ...rows
      .slice(0, Math.max(headerChoices, config.skipRows + 1))
      .map((row, index) => {
        const line = t("headerLine", { number: index + 1 });
        const text = row
          .map((cell) => cell.trim())
          .filter(Boolean)
          .join(", ")
          .slice(0, 60);
        // The rows above the table may carry a balance inside a sentence.
        return {
          value: String(index),
          label: hidden || !text ? line : `${line}: ${text}`,
        };
      }),
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-labelledby="import-sample"
        className="order-first min-w-0 lg:order-last"
      >
        <h3 id="import-sample" className="text-[13px] leading-5 font-medium">
          {t("sampleTitle")}
        </h3>
        <p className="text-xs leading-4 text-muted-foreground">
          {t("sampleNote", { shown: sample.length, total: data.length })}
          {config.skipRows > 0 &&
            ` ${t("skippedRows", { count: config.skipRows })}`}
          {hidden && ` ${t("sampleHidden")}`}
        </p>
        <div className="mt-1.5 overflow-hidden rounded-lg border border-divider">
          <TableFrame label={t("sampleTitle")}>
            <table className="data-table">
              <thead>
                <tr>
                  {Array.from({ length: width }, (_, column) => (
                    <th key={column} scope="col" className="align-top">
                      <span className="block max-w-40 truncate normal-case">
                        {header?.[column]?.trim() ||
                          t("columnNumber", { number: column + 1 })}
                      </span>
                      <span className="mt-1 flex min-h-5 flex-wrap gap-1">
                        {assigned(column).map(({ field }) => (
                          <Badge key={field} tone="primary">
                            {t(`field_${field}`)}
                          </Badge>
                        ))}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sample.map((row, index) => (
                  <tr key={index}>
                    {Array.from({ length: width }, (_, column) => (
                      <td
                        key={column}
                        className={cn(
                          "max-w-52 truncate whitespace-nowrap",
                          assigned(column).length === 0 &&
                            "text-muted-foreground",
                        )}
                        title={shown(row[column] ?? "")}
                      >
                        {shown(row[column] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        </div>
        {check && (
          <div className="mt-2">
            {check.readable === 0 ? (
              <Notice tone="warning" role="status">
                {t("readingNone")}
              </Notice>
            ) : (
              <p
                role="status"
                className="text-xs leading-4 text-muted-foreground"
              >
                {t("readingSome", {
                  readable: check.readable,
                  total: check.total,
                })}
                {example &&
                  ` ${t("dateExample", {
                    raw: example.raw,
                    date: format.dateTime(
                      new Date(`${example.date}T12:00:00Z`),
                      { dateStyle: "long", timeZone: "UTC" },
                    ),
                  })}`}
              </p>
            )}
          </div>
        )}
      </section>
      <div className="flex min-w-0 flex-col gap-4">
        {reused && <Notice role="status">{t(`reusedLayout_${kind}`)}</Notice>}
        <fieldset className="min-w-0">
          <legend className="text-[13px] leading-5 font-semibold">
            {t("formatLegend")}
          </legend>
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-2.5">
            <Choice
              id="map-delimiter"
              label={t("delimiter")}
              options={delimiters.map((value) => ({
                value,
                label: t(`delimiter_${delimiterKey(value)}`),
              }))}
              value={config.delimiter}
              onChange={(value) =>
                onConfig(
                  suggestConfig(content, kind, {
                    delimiter: value as Delimiter,
                  }),
                )
              }
            />
            <Choice
              id="map-date-format"
              label={t("dateFormat")}
              options={dateFormats.map((value) => ({
                value,
                label: t(`dateFormat_${dateFormatKey(value)}`),
              }))}
              value={config.dateFormat}
              onChange={(value) =>
                onConfig({
                  ...config,
                  dateFormat: value as MappingConfig["dateFormat"],
                })
              }
            />
            <Choice
              id="map-decimal"
              label={t("decimalSeparator")}
              options={[
                { value: ",", label: t("decimalComma") },
                { value: ".", label: t("decimalDot") },
              ]}
              value={config.decimalSeparator}
              onChange={(value) =>
                onConfig({
                  ...config,
                  decimalSeparator: value as "," | ".",
                })
              }
            />
            <Choice
              id="map-header"
              label={t("headerRow")}
              options={headerOptions}
              value={config.hasHeader ? String(config.skipRows) : "none"}
              onChange={(value) =>
                onConfig(
                  suggestConfig(content, kind, {
                    delimiter: config.delimiter,
                    headerRow: value === "none" ? null : Number(value),
                  }),
                )
              }
            />
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="text-[13px] leading-5 font-semibold">
            {t("columnsLegend")}
          </legend>
          {kind !== "operations" && (
            <SegmentedControl
              name="map-amount-mode"
              aria-label={t("amountMode")}
              className="mt-1.5"
              value={config.mode}
              onValueChange={(mode) =>
                onConfig({
                  ...config,
                  mode,
                  // A debit column is already money out: inverting would flip purchases.
                  invertSign: kind === "card" && mode === "amount",
                })
              }
              options={(["amount", "debitCredit"] as const).map((mode) => ({
                value: mode,
                label: t(`amountMode_${mode}`),
              }))}
            />
          )}
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2.5">
            {fields.map(({ field, required }) => {
              const value = config.columns[field];
              const options = required
                ? columnOptions
                : [{ value: "", label: none }, ...columnOptions];
              return (
                <Choice
                  key={field}
                  id={`map-${field}`}
                  label={
                    required
                      ? t(`field_${field}`)
                      : `${t(`field_${field}`)} (${t("optional")})`
                  }
                  options={options}
                  value={typeof value === "number" ? String(value) : ""}
                  placeholder={t("columnChoose")}
                  invalid={required && typeof value !== "number"}
                  onChange={(next) => setColumn(field, next)}
                />
              );
            })}
          </div>
          {kind !== "operations" && (
            <Checkbox
              className="mt-3"
              checked={config.invertSign}
              onChange={(event) =>
                onConfig({
                  ...config,
                  invertSign: event.currentTarget.checked,
                })
              }
              label={t("invertSign")}
              description={t(
                kind === "card" ? "invertSignCard" : "invertSignAccount",
              )}
            />
          )}
        </fieldset>
      </div>
    </div>
  );
}

function dateFormatKey(value: MappingConfig["dateFormat"]) {
  return value === "dd/mm/yyyy"
    ? "ddmmyyyy"
    : value === "yyyy-mm-dd"
      ? "yyyymmdd"
      : value === "mm/dd/yyyy"
        ? "mmddyyyy"
        : "dd-mm-yyyy";
}
function delimiterKey(value: Delimiter) {
  return value === ";"
    ? "semicolon"
    : value === ","
      ? "comma"
      : value === "\t"
        ? "tab"
        : "pipe";
}
