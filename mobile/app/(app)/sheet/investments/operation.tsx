import { useState } from "react";
import { useTranslations } from "use-intl";
import { useRecordDay } from "@/lib/use-day-month";
import {
  operationTotal,
  operationTypes,
  type Operation,
} from "@/modules/investments/domain/performance";
import {
  byTotal,
  derivedUnitPrice,
  isUnitPrice,
  operationAnswers,
  operationRequestOf,
  operationRequestProblems,
  quoteOfOperation,
} from "@/modules/investments/read-models/asset-record-answers";
import { marketReferencePrice } from "@/modules/investments/read-models/investments";
import {
  isPositive,
  isZeroAmount,
} from "@/modules/transactions/read-models/amounts";
import {
  DateField,
  FieldGroup,
  MoneyField,
  Segmented,
  SelectField,
  TextField,
} from "~/forms/fields";
import {
  confirmRemoval,
  DecimalField,
  PendingSheet,
  useAnswers,
  useRecordWrite,
} from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { useAssetMarket, useMarketFormat } from "~/investments/market";
import {
  brokerOptions,
  useAssetPage,
  type AssetPage,
} from "~/investments/use-asset-page";
import { accountOption } from "~/planning/parts";
import { Button, Notice } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

export default function OperationSheet() {
  const { id, page } = useAssetPage();
  const extras = useTranslations("InvestmentsExtras");
  const operation = page?.operations.find((item) => item.id === id);
  if (!page || (id && !operation))
    return (
      <PendingSheet title={extras(id ? "editOperation" : "addOperation")} />
    );
  return <OperationForm page={page} operation={operation} />;
}

function OperationForm({
  page,
  operation,
}: {
  page: AssetPage;
  operation?: Operation;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const common = useTranslations("Common");
  const day = useRecordDay();
  const { day: fullDay, instant } = useMarketFormat();
  const [record] = useState(operation);
  const { asset, quotes } = page.view;
  const { brokers, cashAccounts, today } = page;
  const { state } = useAssetMarket(
    asset.id,
    !record && !page.ineligible && !asset.archived,
  );
  const market = state.status === "ready" ? state.view : null;
  const quote = market?.eligible ? market.quote : null;
  const reference =
    quote?.status === "found" && quote.quote.currency === "BRL"
      ? {
          price: marketReferencePrice(quote.quote.price, isUnitPrice),
          when: quote.quote.marketTime,
          stale: quote.stale,
        }
      : null;
  const suggested = reference?.price ?? null;
  const request = (answers: typeof start) =>
    operationRequestOf(answers, asset.id, suggested, record);
  const [start] = useState(() => ({
    ...operationAnswers(
      { accountId: brokers[0]?.id ?? "", date: today },
      record,
    ),
    type: (record?.type ?? "buy") as string,
    cashAccountId: "",
  }));
  const { values, set, bad, ready } = useAnswers(start, (answers) =>
    operationRequestProblems(request(answers)),
  );
  const write = useRecordWrite("/api/investments/operations");
  const [removing, setRemoving] = useState(false);
  const details = request(values);
  const selling = values.type === "sell";
  const derived = derivedUnitPrice(details);
  const saving = quoteOfOperation(details);
  const existing = quotes.find((item) => item.date === details.date);
  // Only what the contract takes can be summed up.
  const total = operationRequestProblems(details).length
    ? null
    : operationTotal({
        type: values.type as Operation["type"],
        quantity: details.quantity,
        unitPrice: details.unitPrice ?? "0",
        grossTotal: details.grossTotal,
        costs: details.costs,
      });
  const save = () => {
    if (!ready()) return;
    setRemoving(false);
    void write.save(
      record
        ? details
        : {
            ...details,
            ...(values.cashAccountId
              ? {
                  cashAccountId: values.cashAccountId,
                  cashDescription: extras(selling ? "cashSold" : "cashBought", {
                    asset: asset.ticker ?? asset.name,
                  }).slice(0, 160),
                }
              : { cashAccountId: null }),
          },
      record,
    );
  };
  const priceNote = byTotal(values)
    ? derived === null
      ? extras("derivedNeedsInputs")
      : isUnitPrice(derived)
        ? extras.rich("derivedUnitPrice", {
            price: () => <Money key="price" inline value={derived} />,
          })
        : extras(isPositive(derived) ? "derivedTooLarge" : "derivedTooSmall")
    : state.status === "loading"
      ? extras("marketReferenceLoading")
      : reference && suggested
        ? extras.rich("marketReferencePrice", {
            price: () => <Money key="price" inline value={suggested} />,
            when: instant(reference.when),
          })
        : record
          ? null
          : extras("priceFromNote");
  return (
    <Sheet
      title={extras(record ? "editOperation" : "addOperation")}
      onSave={save}
      saving={write.pending}
      canSave={page.brokers.length > 0}
      error={write.error}
      errorText={
        write.error === "invalid"
          ? extras(selling ? "sellTooLarge" : "operationBreaksSale")
          : write.error === "conflict" && removing
            ? extras("deleteOperationConflict")
            : null
      }
    >
      {!page.brokers.length && (
        <Notice tone="warning">{t("needBroker")}</Notice>
      )}
      <Segmented
        label={extras("operationType")}
        options={operationTypes.map((type) => ({
          value: type,
          label: extras(`op_${type}`),
        }))}
        value={values.type as Operation["type"]}
        onChange={(type) => set({ type })}
      />
      {values.type === "buy" && (
        <Segmented
          label={extras("priceMode")}
          options={(["unit", "total"] as const).map((mode) => ({
            value: mode,
            label: extras(`priceMode_${mode}`),
          }))}
          value={values.priceMode as "unit" | "total"}
          onChange={(priceMode) => set({ priceMode })}
        />
      )}
      <FieldGroup>
        <DecimalField
          label={t("quantity")}
          value={values.quantity}
          onChange={(quantity) => set({ quantity })}
          error={bad("quantity", extras("quantityError"))}
        />
        {byTotal(values) ? (
          <MoneyField
            label={extras("grossTotal")}
            value={values.grossTotal}
            onChange={(grossTotal) => set({ grossTotal })}
            error={bad("grossTotal", extras("priceError"))}
          />
        ) : (
          <DecimalField
            label={t("price")}
            value={values.unitPrice}
            placeholder={suggested ?? undefined}
            onChange={(unitPrice) => set({ unitPrice })}
            error={bad("unitPrice", extras("priceError"))}
          />
        )}
        <MoneyField
          label={extras("operationCostsLine")}
          value={values.costs}
          onChange={(costs) => set({ costs })}
          error={bad("costs", t("invalidField"))}
        />
      </FieldGroup>
      {priceNote && (
        <Text
          size="small"
          tone="muted-foreground"
          style={{ paddingHorizontal: 16, marginTop: -12 }}
        >
          {priceNote}
        </Text>
      )}
      <FieldGroup>
        <DateField
          label={extras("operationDate")}
          value={values.date}
          max={today}
          onChange={(date) => set({ date })}
          error={bad("date", t("invalidField"))}
        />
        <SelectField
          label={t("brokerAccount")}
          value={values.accountId}
          options={brokerOptions(page)}
          onChange={(accountId) => set({ accountId })}
          error={bad("accountId", t("invalidField"))}
        />
      </FieldGroup>
      {!record && cashAccounts.length > 0 && (
        <FieldGroup note={extras("cashHelp")}>
          <SelectField
            label={extras(selling ? "cashIn" : "cashOut")}
            value={values.cashAccountId}
            options={[
              { value: "", label: t("none"), note: extras("cashNone") },
              ...cashAccounts.map(accountOption),
            ]}
            onChange={(cashAccountId) => set({ cashAccountId })}
          />
        </FieldGroup>
      )}
      <FieldGroup>
        <TextField
          label={extras("itemNoteLine")}
          multiline
          maxLength={300}
          value={values.note}
          onChangeText={(note) => set({ note })}
        />
      </FieldGroup>
      {total !== null && (
        <Text style={{ paddingHorizontal: 16 }}>
          {extras.rich(
            isZeroAmount(details.costs) ? "operationOnFree" : "operationOn",
            {
              date: day(details.date),
              costs: () => <Money key="costs" inline value={details.costs} />,
              total: () => (
                <Money key="total" inline value={total} weight="semibold" />
              ),
            },
          )}
        </Text>
      )}
      {saving &&
        (existing ? (
          <Notice tone="warning">
            {extras.rich("quoteWillKeep", {
              date: fullDay(details.date),
              nature: t(`nature_${existing.nature}`),
              price: () => <Money key="price" inline value={existing.price} />,
            })}
          </Notice>
        ) : (
          <Notice tone="neutral">
            {extras.rich("quoteWillRecord", {
              date: fullDay(details.date),
              price: () => <Money key="price" inline value={saving} />,
            })}
          </Notice>
        ))}
      {record && (
        <Button
          variant="danger"
          title={extras("deleteOperation")}
          disabled={write.pending}
          onPress={() =>
            confirmRemoval({
              title: extras("deleteOperation"),
              note: `${extras("deleteOperationConfirm")}${record.cashEntryId ? ` ${extras("cashStays")}` : ""}`,
              confirm: extras("confirmDelete"),
              cancel: common("cancel"),
              onConfirm: () => {
                setRemoving(true);
                void write.remove(record.id);
              },
            })
          }
        />
      )}
    </Sheet>
  );
}
