"use client";
import { useLocale, useTranslations } from "next-intl";
import {
  ResourceForm,
  normalizeMoney,
  type Field,
  type Values,
} from "@/components/forms/resource-form";
import { Notice } from "@/components/ui/notice";
import {
  assetClasses,
  causes,
  incomeKinds,
  netWorthKinds,
  quoteNatures,
  type Asset,
  type Declaration,
  type Income,
  type NetWorthItem,
  type Quote,
} from "../domain/portfolio";
import {
  eventTypes,
  operationTypes,
  type Operation,
} from "../domain/performance";
import { eventEffectKey, formatDecimal } from "./format-decimal";

const common = (t: ReturnType<typeof useTranslations>) => ({
  savingLabel: t("saving"),
  savedLabel: t("saved"),
  invalidLabel: t("invalidField"),
});
const decimal = (value: unknown) => normalizeMoney(String(value));

export function AssetForm({ asset }: { asset?: Asset }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const fields: Field[] = [
    { name: "name", label: t("assetName"), type: "text", max: 80, wide: true },
    {
      name: "ticker",
      label: t("ticker"),
      type: "text",
      max: 12,
      optional: true,
      hint: t("tickerHint"),
    },
    {
      name: "assetClass",
      label: t("assetClass"),
      type: "select",
      options: assetClasses.map((c) => ({ value: c, label: t(`class_${c}`) })),
    },
    { name: "listed", label: t("listed"), type: "checkbox" },
  ];
  return (
    <ResourceForm
      id={`asset-${asset?.id ?? "new"}`}
      fields={fields}
      initial={{
        name: asset?.name ?? "",
        ticker: asset?.ticker ?? "",
        assetClass: asset?.assetClass ?? "stock-on",
        listed: asset?.listed ?? true,
      }}
      endpoint={
        asset
          ? `/api/investments/assets/${asset.id}`
          : "/api/investments/assets"
      }
      method={asset ? "PATCH" : "POST"}
      build={(v) => {
        const details = {
          name: String(v.name).trim(),
          ticker: String(v.ticker).trim()
            ? String(v.ticker).trim().toUpperCase()
            : null,
          assetClass: v.assetClass,
          listed: v.listed === true,
          currency: "BRL",
        };
        return asset
          ? { action: "edit", version: asset.version, details }
          : details;
      }}
      preview={(v) =>
        v.assetClass === "crypto" && (
          <Notice role="note">{extras("cryptoNote")}</Notice>
        )
      }
      submitLabel={t(asset ? "saveChanges" : "createAsset")}
      reviewHref="/app/investments"
      resetOnSuccess={!asset}
      {...common(t)}
    />
  );
}

export function DeclarationForm({
  assetId,
  accounts,
  today,
  declaration,
}: {
  assetId: string;
  accounts: { id: string; nickname: string }[];
  today: string;
  declaration?: Declaration;
}) {
  const t = useTranslations("Investments");
  const fields: Field[] = [
    {
      name: "accountId",
      label: t("brokerAccount"),
      type: "select",
      options: accounts.map((a) => ({ value: a.id, label: a.nickname })),
    },
    {
      name: "effectiveDate",
      label: t("effectiveDate"),
      type: "date",
      hint: t("effectiveDateHint"),
    },
    {
      name: "quantity",
      label: t("quantity"),
      type: "decimal",
      places: 8,
      hint: t("quantityHint"),
    },
    {
      name: "costTotal",
      label: t("costTotal"),
      type: "money",
      optional: true,
      hint: t("costHint"),
    },
    {
      name: "cause",
      label: t("cause"),
      type: "select",
      options: causes.map((c) => ({ value: c, label: t(`cause_${c}`) })),
      hint: t("causeHint"),
    },
    {
      name: "note",
      label: t("note"),
      type: "text",
      max: 300,
      optional: true,
      wide: true,
    },
  ];
  return (
    <ResourceForm
      id={`declaration-${declaration?.id ?? "new"}`}
      fields={fields}
      initial={{
        accountId: declaration?.accountId ?? accounts[0]?.id ?? "",
        effectiveDate: declaration?.effectiveDate ?? today,
        quantity: declaration?.quantity ?? "",
        costTotal: declaration?.costTotal ?? "",
        cause: declaration?.cause ?? "unspecified",
        note: declaration?.note ?? "",
      }}
      endpoint={
        declaration
          ? `/api/investments/declarations/${declaration.id}`
          : "/api/investments/declarations"
      }
      method={declaration ? "PATCH" : "POST"}
      build={(v) => {
        const details = {
          accountId: v.accountId,
          assetId,
          effectiveDate: v.effectiveDate,
          quantity: decimal(v.quantity),
          costTotal: String(v.costTotal).trim() ? decimal(v.costTotal) : null,
          cause: v.cause,
          note: String(v.note).trim(),
        };
        return declaration
          ? { version: declaration.version, details }
          : details;
      }}
      submitLabel={t(declaration ? "reviseDeclaration" : "declarePosition")}
      reviewHref={`/app/investments/assets/${assetId}`}
      resetOnSuccess={!declaration}
      {...common(t)}
    />
  );
}

export function QuoteForm({
  assetId,
  today,
  quote,
}: {
  assetId: string;
  today: string;
  quote?: Quote;
}) {
  const t = useTranslations("Investments");
  const fields: Field[] = [
    { name: "date", label: t("quoteDate"), type: "date" },
    {
      name: "price",
      label: t("price"),
      type: "decimal",
      places: 6,
      positive: true,
      hint: t("priceHint"),
    },
    {
      name: "nature",
      label: t("nature"),
      type: "select",
      options: quoteNatures.map((n) => ({ value: n, label: t(`nature_${n}`) })),
    },
    {
      name: "source",
      label: t("source"),
      type: "text",
      max: 80,
      optional: true,
    },
  ];
  return (
    <ResourceForm
      id={`quote-${quote?.id ?? "new"}`}
      fields={fields}
      initial={{
        date: quote?.date ?? today,
        price: quote?.price ?? "",
        nature: quote?.nature ?? "manual",
        source: quote?.source ?? "",
      }}
      endpoint={
        quote
          ? `/api/investments/quotes/${quote.id}`
          : "/api/investments/quotes"
      }
      method={quote ? "PATCH" : "POST"}
      build={(v) => {
        const details = {
          assetId,
          date: v.date,
          price: decimal(v.price),
          nature: v.nature,
          source: String(v.source).trim(),
        };
        return quote ? { version: quote.version, details } : details;
      }}
      submitLabel={t(quote ? "saveChanges" : "addQuote")}
      reviewHref={`/app/investments/assets/${assetId}`}
      resetOnSuccess={!quote}
      {...common(t)}
    />
  );
}

export function IncomeForm({
  assetId,
  accounts,
  today,
  income,
}: {
  assetId: string;
  accounts: { id: string; nickname: string }[];
  today: string;
  income?: Income;
}) {
  const t = useTranslations("Investments");
  const fields: Field[] = [
    {
      name: "kind",
      label: t("incomeKind"),
      type: "select",
      options: incomeKinds.map((k) => ({ value: k, label: t(`income_${k}`) })),
    },
    {
      name: "status",
      label: t("incomeStatus"),
      type: "select",
      options: [
        { value: "expected", label: t("status_expected") },
        { value: "received", label: t("status_received") },
      ],
    },
    { name: "date", label: t("incomeDate"), type: "date" },
    {
      name: "rightsDate",
      label: t("rightsDate"),
      type: "date",
      optional: true,
      hint: t("rightsDateHint"),
    },
    {
      name: "entryMode",
      label: t("entryMode"),
      type: "select",
      options: [
        { value: "total", label: t("mode_total") },
        { value: "per-unit", label: t("mode_unit") },
      ],
      hint: t("entryModeHint"),
    },
    {
      name: "total",
      label: t("incomeTotal"),
      type: "money",
      when: (v) => v.entryMode === "total",
    },
    {
      name: "unitValue",
      label: t("incomeUnit"),
      type: "decimal",
      places: 8,
      positive: true,
      when: (v) => v.entryMode === "per-unit",
    },
    {
      name: "eligibleQuantity",
      label: t("eligibleQuantity"),
      type: "decimal",
      places: 8,
      optional: true,
      hint: t("eligibleHint"),
    },
    {
      name: "quantityBasis",
      label: t("quantityBasis"),
      type: "select",
      options: [
        { value: "declared", label: t("basis_declared") },
        { value: "estimated", label: t("basis_estimated") },
      ],
    },
    { name: "gross", label: t("gross"), type: "checkbox" },
    {
      name: "accountId",
      label: t("destinationAccount"),
      type: "select",
      options: [
        { value: "", label: t("none") },
        ...accounts.map((a) => ({ value: a.id, label: a.nickname })),
      ],
    },
    {
      name: "note",
      label: t("note"),
      type: "text",
      max: 300,
      optional: true,
      wide: true,
    },
  ];
  return (
    <ResourceForm
      id={`income-${income?.id ?? "new"}`}
      fields={fields}
      initial={{
        kind: income?.kind ?? "dividend",
        status: income?.status ?? "received",
        date: income?.date ?? today,
        rightsDate: income?.rightsDate ?? "",
        entryMode: income?.entryMode ?? "total",
        total: income?.total ?? "",
        unitValue: income?.unitValue ?? "",
        eligibleQuantity: income?.eligibleQuantity ?? "",
        quantityBasis: income?.quantityBasis ?? "declared",
        gross: income?.gross ?? true,
        accountId: income?.accountId ?? "",
        note: income?.note ?? "",
      }}
      endpoint={
        income
          ? `/api/investments/incomes/${income.id}`
          : "/api/investments/incomes"
      }
      method={income ? "PATCH" : "POST"}
      build={(v) => {
        const quantity = String(v.eligibleQuantity).trim();
        const details = {
          assetId,
          kind: v.kind,
          status: v.status,
          date: v.date,
          rightsDate: v.rightsDate || null,
          entryMode: v.entryMode,
          unitValue: v.entryMode === "per-unit" ? decimal(v.unitValue) : null,
          total: v.entryMode === "total" ? decimal(v.total) : null,
          gross: v.gross === true,
          eligibleQuantity: quantity ? decimal(quantity) : null,
          quantityBasis: quantity ? v.quantityBasis : null,
          accountId: v.accountId || null,
          note: String(v.note).trim(),
        };
        return income
          ? { action: "edit", version: income.version, details }
          : details;
      }}
      submitLabel={t(income ? "saveChanges" : "addIncome")}
      reviewHref={`/app/investments/assets/${assetId}`}
      resetOnSuccess={!income}
      {...common(t)}
    />
  );
}

export function NetWorthItemForm({
  item,
  today,
}: {
  item?: NetWorthItem;
  today: string;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const isDebt = (v: Values) => v.side === "liability";
  const hasTerms = (v: Values) => isDebt(v) && v.hasTerms === true;
  const fields: Field[] = [
    {
      name: "side",
      label: t("itemSide"),
      type: "select",
      // A saved item keeps its side: the server refuses moving a debt to the assets.
      when: () => !item,
      options: [
        { value: "asset", label: t("side_asset") },
        { value: "liability", label: t("side_liability") },
      ],
    },
    {
      name: "kindAsset",
      label: t("itemKind"),
      type: "select",
      when: (v) => !isDebt(v),
      options: netWorthKinds.asset.map((k) => ({
        value: k,
        label: t(`item_${k}`),
      })),
    },
    {
      name: "kindLiability",
      label: t("itemKind"),
      type: "select",
      when: isDebt,
      options: netWorthKinds.liability.map((k) => ({
        value: k,
        label: t(`item_${k}`),
      })),
    },
    { name: "name", label: t("assetName"), type: "text", max: 80, wide: true },
    {
      name: "value",
      label: t("itemValue"),
      type: "money",
      hint: t("itemValueHint"),
    },
    { name: "valueDate", label: t("valueDate"), type: "date" },
    {
      name: "principal",
      label: t("principal"),
      type: "money",
      optional: true,
      when: isDebt,
      hint: t("principalHint"),
    },
    {
      name: "hasTerms",
      label: extras("debtTerms"),
      type: "checkbox",
      wide: true,
      when: isDebt,
    },
    {
      name: "installmentAmount",
      label: extras("installmentAmount"),
      type: "money",
      when: hasTerms,
    },
    {
      name: "installmentsRemaining",
      label: extras("installmentsRemaining"),
      type: "integer",
      min: 1,
      max: 600,
      hint: extras("installmentsRemainingHint"),
      when: hasTerms,
    },
    {
      name: "nextDue",
      label: extras("nextDue"),
      type: "date",
      when: hasTerms,
    },
    {
      name: "annualRate",
      label: extras("annualRate"),
      type: "decimal",
      places: 4,
      optional: true,
      hint: extras("annualRateHint"),
      when: hasTerms,
    },
    {
      name: "debtNature",
      label: extras("debtNature"),
      type: "select",
      wide: true,
      hint: extras("debtNatureHint"),
      when: hasTerms,
      options: [
        { value: "informed", label: extras("nature_informed") },
        { value: "estimated", label: extras("nature_estimated") },
      ],
    },
    {
      name: "note",
      label: t("note"),
      type: "text",
      max: 300,
      optional: true,
      wide: true,
    },
  ];
  return (
    <ResourceForm
      id={`item-${item?.id ?? "new"}`}
      fields={fields}
      initial={{
        side: item?.side ?? "asset",
        kindAsset: item?.side === "asset" ? item.kind : netWorthKinds.asset[0],
        kindLiability:
          item?.side === "liability" ? item.kind : netWorthKinds.liability[0],
        name: item?.name ?? "",
        value: item?.value ?? "",
        valueDate: item?.valueDate ?? today,
        principal: item?.principal ?? "",
        hasTerms: !!item?.debt,
        installmentAmount: item?.debt?.installmentAmount ?? "",
        installmentsRemaining: item?.debt
          ? String(item.debt.installmentsRemaining)
          : "",
        nextDue: item?.debt?.nextDue ?? "",
        annualRate: item?.debt?.annualRate ?? "",
        debtNature: item?.debt?.nature ?? "informed",
        note: item?.note ?? "",
      }}
      endpoint={
        item ? `/api/investments/items/${item.id}` : "/api/investments/items"
      }
      method={item ? "PATCH" : "POST"}
      build={(v) => {
        const debt = isDebt(v);
        const rate = String(v.annualRate).trim();
        const details = {
          side: v.side,
          kind: debt ? v.kindLiability : v.kindAsset,
          name: String(v.name).trim(),
          value: decimal(v.value),
          valueDate: v.valueDate,
          principal:
            debt && String(v.principal).trim() ? decimal(v.principal) : null,
          note: String(v.note).trim(),
          debt: hasTerms(v)
            ? {
                installmentAmount: decimal(v.installmentAmount),
                installmentsRemaining: Number(v.installmentsRemaining),
                nextDue: v.nextDue,
                annualRate: rate ? normalizeMoney(rate) : null,
                nature: v.debtNature,
              }
            : null,
        };
        return item
          ? { action: "edit", version: item.version, details }
          : details;
      }}
      submitLabel={t(item ? "saveChanges" : "addItem")}
      reviewHref="/app/investments/net-worth"
      resetOnSuccess={!item}
      {...common(t)}
    />
  );
}

export function OperationForm({
  assetId,
  accounts,
  today,
  operation,
}: {
  assetId: string;
  accounts: { id: string; nickname: string }[];
  today: string;
  operation?: Operation;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const fields: Field[] = [
    {
      name: "type",
      label: extras("operationType"),
      type: "select",
      options: operationTypes.map((type) => ({
        value: type,
        label: extras(`op_${type}`),
      })),
    },
    {
      name: "accountId",
      label: t("brokerAccount"),
      type: "select",
      options: accounts.map((a) => ({ value: a.id, label: a.nickname })),
    },
    { name: "date", label: extras("operationDate"), type: "date" },
    {
      name: "quantity",
      label: t("quantity"),
      type: "decimal",
      places: 8,
      positive: true,
      hint: extras("operationQuantityHint"),
    },
    {
      name: "unitPrice",
      label: t("price"),
      type: "decimal",
      places: 6,
      positive: true,
      hint: t("priceHint"),
    },
    {
      name: "costs",
      label: extras("operationCosts"),
      type: "money",
      hint: extras("operationCostsHint"),
    },
    {
      name: "note",
      label: t("note"),
      type: "text",
      max: 300,
      optional: true,
      wide: true,
    },
  ];
  return (
    <ResourceForm
      id={`operation-${operation?.id ?? "new"}`}
      fields={fields}
      initial={{
        type: operation?.type ?? "buy",
        accountId: operation?.accountId ?? accounts[0]?.id ?? "",
        date: operation?.date ?? today,
        quantity: operation?.quantity ?? "",
        unitPrice: operation?.unitPrice ?? "",
        costs: operation?.costs ?? "0",
        note: operation?.note ?? "",
      }}
      endpoint={
        operation
          ? `/api/investments/operations/${operation.id}`
          : "/api/investments/operations"
      }
      method={operation ? "PATCH" : "POST"}
      build={(v) => {
        const details = {
          assetId,
          accountId: v.accountId,
          type: v.type,
          date: v.date,
          quantity: decimal(v.quantity),
          unitPrice: decimal(v.unitPrice),
          costs: decimal(v.costs),
          note: String(v.note).trim(),
        };
        return operation ? { version: operation.version, details } : details;
      }}
      // The fields are already checked here, so the server's refusal is about the position.
      failureMessage={(failure, v) =>
        failure === "invalid"
          ? extras(v.type === "sell" ? "sellTooLarge" : "operationBreaksSale")
          : null
      }
      submitLabel={operation ? t("saveChanges") : extras("addOperation")}
      reviewHref={`/app/investments/assets/${assetId}`}
      resetOnSuccess={!operation}
      {...common(t)}
    />
  );
}

export function EventForm({
  assetId,
  today,
}: {
  assetId: string;
  today: string;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const locale = useLocale();
  const factor = /^[1-9]\d{0,8}(\.\d{1,8})?$/;
  const fields: Field[] = [
    {
      name: "type",
      label: extras("eventType"),
      type: "select",
      options: eventTypes.map((type) => ({
        value: type,
        label: extras(`event_${type}`),
      })),
    },
    {
      name: "date",
      label: extras("eventDate"),
      type: "date",
      hint: extras("eventDateHint"),
    },
    {
      name: "factorFrom",
      label: extras("factorFrom"),
      type: "decimal",
      places: 8,
      positive: true,
      hint: extras("factorHint"),
    },
    {
      name: "factorTo",
      label: extras("factorTo"),
      type: "decimal",
      places: 8,
      positive: true,
      hint: extras("factorHint"),
    },
    {
      name: "note",
      label: t("note"),
      type: "text",
      max: 300,
      optional: true,
      wide: true,
    },
  ];
  return (
    <ResourceForm
      id="event-new"
      fields={fields}
      initial={{
        type: "split",
        date: today,
        factorFrom: "",
        factorTo: "",
        note: "",
      }}
      endpoint="/api/investments/events"
      method="POST"
      build={(v) => ({
        assetId,
        type: v.type,
        date: v.date,
        factorFrom: decimal(v.factorFrom),
        factorTo: decimal(v.factorTo),
        note: String(v.note).trim(),
      })}
      preview={(v) => {
        const from = decimal(v.factorFrom);
        const to = decimal(v.factorTo);
        if (!factor.test(from) || !factor.test(to)) return null;
        // Factors are ratios, not money: comparing them only guards against swapping the order.
        const grows = Number(to) > Number(from);
        const swapped = v.type === "reverse-split" ? grows : !grows;
        return (
          <Notice tone={swapped ? "warning" : "info"}>
            {extras("eventEffectPreview", {
              effect: extras(eventEffectKey(from), {
                from: formatDecimal(from, locale),
                to: formatDecimal(to, locale),
              }),
            })}
            {swapped ? ` ${extras("eventDirectionWarning")}` : ""}
          </Notice>
        );
      }}
      failureMessage={(failure) =>
        failure === "invalid" ? extras("eventInvalid") : null
      }
      submitLabel={extras("addEvent")}
      reviewHref={`/app/investments/assets/${assetId}`}
      resetOnSuccess
      {...common(t)}
    />
  );
}
