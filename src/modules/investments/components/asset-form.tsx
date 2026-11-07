"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import {
  assetClasses,
  assetDetailsOfKind,
  normalizeAssetClass,
  type Asset,
  type AssetClass,
} from "../domain/portfolio";
import { TickerCombobox, type TickerSuggestion } from "./ticker-combobox";

const tickerPattern = /^[A-Z0-9]{3,12}$/;

/**
 * Registers or edits an asset. The ticker field searches the exchange listing and fills the name
 * and type; without the search the person types all three. Listing stays an independent choice.
 */
export function AssetForm({ asset }: { asset?: Asset }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const id = `asset-${asset?.id ?? "new"}`;
  const initialKind = asset
    ? normalizeAssetClass(asset.assetClass)
    : ("stock" as AssetClass);
  const initial = {
    ticker: asset?.ticker ?? "",
    name: asset?.name ?? "",
    kind: initialKind,
    listed: initialKind === "crypto" ? false : (asset?.listed ?? true),
  };
  const [values, setValues] = useState(initial);
  // The name a suggestion wrote, so a later choice may replace it but never the person's own.
  const [autoName, setAutoName] = useState<string | null>(null);
  const [registered, setRegistered] = useState<TickerSuggestion | null>(null);
  const [searchDown, setSearchDown] = useState(false);
  const [bad, setBad] = useState<string[]>([]);
  const ticker = values.ticker.trim().toUpperCase();
  const name = values.name.trim();

  return (
    <div className="@container">
      <form
        noValidate
        className="mt-2 grid gap-3.5 @md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const found = [
            ticker && !tickerPattern.test(ticker) && "ticker",
            (!name || values.name.length > 80) && "name",
          ].filter((v): v is string => !!v);
          setBad(found);
          if (found.length) {
            document.getElementById(`${id}-${found[0]}`)?.focus();
            return;
          }
          const details = {
            name,
            ticker: ticker || null,
            assetClass: values.kind,
            listed: values.listed,
            currency: "BRL",
          };
          const result = await send(
            asset
              ? `/api/investments/assets/${asset.id}`
              : "/api/investments/assets",
            asset ? "PATCH" : "POST",
            asset
              ? { action: "edit", version: asset.version, details }
              : details,
          );
          if (!result) return;
          if (!asset) {
            setValues(initial);
            setAutoName(null);
            setRegistered(null);
          }
          dialog?.complete(t("saved"));
          router.refresh();
        }}
      >
        <fieldset disabled={!ready || pending} className="contents">
          <Field
            id={`${id}-ticker`}
            label={t("ticker")}
            className="@md:col-span-2"
            help={
              <HelpPopover label={t("ticker")}>
                {t("tickerSearchHelp")}
              </HelpPopover>
            }
            error={bad.includes("ticker") && t("tickerInvalid")}
          >
            <TickerCombobox
              id={`${id}-ticker`}
              value={values.ticker}
              onValueChange={(ticker) => {
                setValues((current) => ({ ...current, ticker }));
                setRegistered(null);
                setSearchDown(false);
              }}
              onAvailability={(available) => setSearchDown(!available)}
              onChoose={(suggestion) => {
                if (suggestion.assetId && suggestion.assetId !== asset?.id) {
                  // Already registered: point there instead of starting a duplicate.
                  setRegistered(suggestion);
                  return;
                }
                setRegistered(null);
                const suggestedDetails = assetDetailsOfKind(suggestion.kind);
                const suggestedName = suggestion.name?.slice(0, 80).trim();
                const fillName =
                  suggestedName &&
                  (!values.name.trim() || values.name === autoName);
                setValues((current) => ({
                  ticker: suggestion.symbol,
                  name: fillName ? suggestedName : current.name,
                  kind: suggestedDetails.assetClass,
                  listed: suggestedDetails.listed,
                }));
                if (fillName) setAutoName(suggestedName);
              }}
            />
          </Field>
          {registered && (
            <Notice tone="warning" role="status" className="@md:col-span-2">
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
            <Notice role="note" className="@md:col-span-2">
              {t("tickerSearchUnavailable")}
            </Notice>
          )}
          <Field
            id={`${id}-name`}
            label={t("assetName")}
            error={bad.includes("name") && t("invalidField")}
          >
            <Input
              maxLength={80}
              value={values.name}
              onChange={(e) => {
                setAutoName(null);
                setValues((current) => ({ ...current, name: e.target.value }));
              }}
            />
          </Field>
          <Field
            id={`${id}-kind`}
            label={t("assetKind")}
            help={
              <HelpPopover label={t("assetKind")}>
                {t("assetKindHelp")}
              </HelpPopover>
            }
          >
            <Select
              value={values.kind}
              onValueChange={(kind) => {
                setValues((current) => ({
                  ...current,
                  kind: kind as AssetClass,
                  listed: kind === "crypto" ? false : current.listed,
                }));
              }}
              options={assetClasses.map((kind) => ({
                value: kind,
                label: t(`class_${kind}`),
              }))}
            />
          </Field>
          <div className="@md:col-span-2">
            <Checkbox
              checked={values.listed}
              disabled={values.kind === "crypto"}
              label={t("listed")}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  listed: event.currentTarget.checked,
                }))
              }
            />
          </div>
          {values.kind === "crypto" && (
            <div className="@md:col-span-2">
              <Notice role="note">{extras("cryptoNote")}</Notice>
            </div>
          )}
          <div
            className={`flex flex-wrap items-center gap-2 @md:col-span-2 ${dialog ? "justify-end border-t border-divider pt-4" : ""}`}
          >
            <FormDialogCancel />
            <Button type="submit" aria-busy={pending}>
              {pending ? t("saving") : t(asset ? "saveChanges" : "createAsset")}
            </Button>
          </div>
        </fieldset>
        <div className="@md:col-span-2">
          <MutationError error={error} reviewHref="/app/investments" />
        </div>
      </form>
    </div>
  );
}
