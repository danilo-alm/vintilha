"use client";
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { RecordForm } from "@/components/forms/record-form";
import type { Values } from "@/components/forms/fields";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import {
  assetClasses,
  assetDetailsOfKind,
  type Asset,
  type AssetClass,
} from "../domain/portfolio";
import {
  assetAnswers,
  assetDetailsOf,
  assetProblems,
} from "../read-models/asset-record-answers";
import { TickerCombobox, type TickerSuggestion } from "./ticker-combobox";

/**
 * Registers or changes an asset. The code searches the exchange listing: choosing a suggestion
 * answers the name and the type too, and only what it did not answer is asked.
 */
export function AssetForm({ asset }: { asset?: Asset }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const crypto = (values: Values) => values.kind === "crypto";
  return (
    <RecordForm
      record={asset}
      name="asset"
      url="/api/investments/assets"
      recordKey="asset"
      answers={assetAnswers}
      data={(values, record) => {
        const found = !!values.listing && values.listing === values.ticker;
        return [
          {
            id: "ticker",
            question: extras("tickerQuestion"),
            help: t("tickerSearchHelp"),
            fields: [
              {
                name: "ticker",
                label: t("ticker"),
                type: "text",
                max: 40,
                optional: true,
              },
            ],
            content: record
              ? undefined
              : ({ refused, change, choose }) => (
                  <TickerStep
                    value={String(values.ticker)}
                    refused={refused.includes("ticker")}
                    onValueChange={(ticker) => change({ ticker })}
                    onChoose={choose}
                  />
                ),
          },
          {
            id: "name",
            question:
              found && values.name ? undefined : extras("assetNameQuestion"),
            fields: [
              { name: "name", label: t("assetName"), type: "text", max: 80 },
            ],
          },
          {
            id: "kind",
            question: found ? undefined : extras("assetKindQuestion"),
            help: t("assetKindHelp"),
            fields: [
              {
                name: "kind",
                label: t("assetKind"),
                type: "select",
                hint: t("assetKindHelp"),
                options: assetClasses.map((kind) => ({
                  value: kind,
                  label: t(`class_${kind}`),
                })),
              },
            ],
          },
          {
            id: "listed",
            label: t("listed"),
            fields: [
              {
                name: "listed",
                label: t("listed"),
                type: "checkbox",
                when: (v) => !crypto(v),
              },
            ],
          },
        ];
      }}
      details={assetDetailsOf}
      problems={assetProblems}
      message={(field) =>
        field === "ticker"
          ? t("tickerInvalid")
          : field === "name"
            ? extras("itemNameError")
            : undefined
      }
      summary={(values) =>
        crypto(values) ? (
          <Notice role="note" className="mb-2">
            {extras("cryptoNote")}
          </Notice>
        ) : values.listing ? (
          <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
            <span className="font-medium text-foreground">
              {String(values.name)}
            </span>{" "}
            · {t(`class_${values.kind as AssetClass}`)}
          </p>
        ) : null
      }
      submitLabel={t("createAsset")}
      savedLabel={t("saved")}
      reviewHref="/app/investments"
    />
  );
}

function TickerStep({
  value,
  refused,
  onValueChange,
  onChoose,
}: {
  value: string;
  refused: boolean;
  onValueChange: (ticker: string) => void;
  onChoose: (patch: Partial<Values>) => void;
}) {
  const t = useTranslations("Investments");
  const [registered, setRegistered] = useState<TickerSuggestion | null>(null);
  const [searchDown, setSearchDown] = useState(false);
  return (
    <>
      <Field
        id="asset-ticker"
        label={t("ticker")}
        error={refused && t("tickerInvalid")}
      >
        <TickerCombobox
          id="asset-ticker"
          value={value}
          onValueChange={(ticker) => {
            onValueChange(ticker);
            setRegistered(null);
            setSearchDown(false);
          }}
          onAvailability={(available) => setSearchDown(!available)}
          onChoose={(suggestion) => {
            // Already registered: point there instead of starting a duplicate.
            if (suggestion.assetId) return setRegistered(suggestion);
            const { assetClass, listed } = assetDetailsOfKind(suggestion.kind);
            const name = suggestion.name?.slice(0, 80).trim();
            onChoose({
              ticker: suggestion.symbol,
              listing: suggestion.symbol,
              kind: assetClass,
              listed,
              ...(name && { name }),
            });
          }}
        />
      </Field>
      {registered && (
        <Notice tone="warning" role="status">
          {t("tickerRegisteredNotice", { symbol: registered.symbol })}{" "}
          <Link
            href={`/app/investments/assets/${registered.assetId}`}
            className="font-medium text-primary underline underline-offset-2"
          >
            {t("tickerRegisteredOpen")}
          </Link>
        </Notice>
      )}
      {searchDown && (
        <Notice role="note">{t("tickerSearchUnavailable")}</Notice>
      )}
    </>
  );
}
