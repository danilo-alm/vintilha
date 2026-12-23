"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Split } from "lucide-react";
import { todayInBrazil } from "@/lib/brazil-date";
import { useOpeningDates } from "@/lib/entity-selectors";
import { useHydrated } from "@/lib/use-hydrated";
import { Select, type SelectOption } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { Disclosure } from "@/components/ui/disclosure";
import { useFormDialog } from "@/components/ui/form-dialog";
import type { AccountView } from "@/modules/accounts/domain/account";
import {
  kinds,
  statuses,
  type EntryDetails,
  type EntryView,
  type Label,
} from "../domain/ledger";
import { detailsSchema } from "../contracts/validation";
import { normalizeAmount, splitBalance } from "../read-models/split-balance";
import { defaultLabelIcon } from "../domain/label-icon";
import { Textarea } from "@/components/ui/textarea";
import { MutationError, useMutation } from "./mutation";
import { StarterCategories } from "./starter-categories";
import { LabelIcon } from "./label-icon";
import { PayeeInput } from "./payee-input";
import { SplitEditor, type SplitPart } from "./split-editor";
import { MoneyInput } from "@/components/ui/money-input";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLegend } from "@/components/ui/field";
import { fieldHint } from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";
import { SegmentedControl } from "@/components/ui/segmented-control";
type FormField = Exclude<keyof EntryDetails, "cardPayment">;
type EntryFormRecordBase = Pick<
  EntryView,
  | "id"
  | "version"
  | "kind"
  | "amount"
  | "currency"
  | "accountId"
  | "destinationAccountId"
  | "date"
  | "destinationDate"
  | "description"
  | "payee"
  | "notes"
  | "categoryId"
  | "tagIds"
  | "status"
  | "direction"
  | "destinationAmount"
  | "splits"
>;
export type EntryFormRecord = Omit<EntryFormRecordBase, "reconciliationId"> & {
  reconciliationId?: EntryView["reconciliationId"] | boolean;
};
export function EntryForm({
  accounts,
  labels,
  entry,
  returnQuery = "",
  initialAccountId,
  fixedAccountId,
}: {
  accounts: Array<
    Pick<AccountView, "id" | "nickname" | "currency"> &
      Partial<Pick<AccountView, "archived">>
  >;
  labels: Array<Pick<Label, "id" | "name" | "type" | "icon" | "parentId">>;
  entry?: EntryFormRecord;
  returnQuery?: string;
  initialAccountId?: string;
  /** Keeps contextual creation on its account while allowing other transfer destinations. */
  fixedAccountId?: string;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const payees = useTranslations("Payees");
  const format = useFormatter();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const mutation = useMutation();
  const requestId = useRef<string | null>(null);
  const [parts, setParts] = useState<SplitPart[] | null>(
    entry?.splits?.length
      ? entry.splits.map((part) => ({
          key: part.id,
          id: part.id,
          categoryId: part.categoryId ?? "",
          amount: part.amount,
          note: part.note,
        }))
      : null,
  );
  const [splitError, setSplitError] = useState(false);
  /** Category that came with the chosen payee, while the person has not changed it. */
  const [payeeCategory, setPayeeCategory] = useState<string | null>(null);
  // A conciliated record only changes after the user confirms the validated values.
  const [confirming, setConfirming] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    control: formControl,
    setError,
    setFocus,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<EntryDetails>({
    defaultValues: entry
      ? {
          kind: entry.kind,
          amount: entry.amount,
          currency: entry.currency,
          accountId: entry.accountId,
          destinationAccountId: entry.destinationAccountId,
          date: entry.date,
          destinationDate: entry.destinationDate,
          description: entry.description,
          payee: entry.payee,
          notes: entry.notes,
          categoryId: entry.categoryId,
          tagIds: entry.tagIds,
          status: entry.status,
          direction: entry.direction ?? "in",
          destinationAmount: entry.destinationAmount ?? "",
        }
      : {
          kind: "expense",
          amount: "",
          currency: "BRL",
          accountId:
            fixedAccountId ??
            accounts.find((a) => a.id === initialAccountId)?.id ??
            accounts[0]?.id ??
            "",
          destinationAccountId: null,
          date: todayInBrazil(),
          destinationDate: null,
          description: "",
          payee: "",
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted",
          direction: "in",
          destinationAmount: "",
        },
  });
  const kind = useWatch({ control: formControl, name: "kind" });
  const total = useWatch({ control: formControl, name: "amount" });
  const categoryId = useWatch({ control: formControl, name: "categoryId" });
  const accountId = useWatch({ control: formControl, name: "accountId" });
  const destinationId = useWatch({
    control: formControl,
    name: "destinationAccountId",
  });
  const date = useWatch({ control: formControl, name: "date" });
  const destinationDate = useWatch({
    control: formControl,
    name: "destinationDate",
  });
  const effectiveAccountId = fixedAccountId ?? accountId;
  // The currency belongs to the account, not to the form.
  const currency =
    accounts.find((account) => account.id === effectiveAccountId)?.currency ??
    entry?.currency ??
    "BRL";
  const destinationCurrency = accounts.find(
    (account) => account.id === destinationId,
  )?.currency;
  const crossCurrency =
    kind === "transfer" &&
    !!destinationCurrency &&
    destinationCurrency !== currency;
  // A movement before the opening balance enters the history but never the balance (D-28).
  const openingDates = useOpeningDates();
  const beforeOpening = [
    [effectiveAccountId, date] as const,
    ...(kind === "transfer" ? [[destinationId, destinationDate] as const] : []),
  ].flatMap(([id, day]) => {
    const opening = id ? openingDates.get(id) : undefined;
    const nickname = accounts.find((account) => account.id === id)?.nickname;
    return id && day && opening && nickname && day < opening
      ? [{ id, nickname, opening }]
      : [];
  });
  const directed = kind === "adjustment" || kind === "reimbursement";
  const categorized = kind === "income" || kind === "expense";
  const categoryOptions: SelectOption[] = [
    {
      value: "",
      label: t("uncategorized"),
      icon: <LabelIcon icon="uncategorized" />,
    },
    ...labels
      .filter((l) => l.type === "category")
      .map((l) => ({
        value: l.id,
        label: `${l.parentId ? `${labels.find((p) => p.id === l.parentId)?.name} / ` : ""}${l.name}`,
        icon: <LabelIcon icon={l.icon ?? defaultLabelIcon(l.type)} />,
      })),
  ];
  function finish(result: { entry: { id: string } }) {
    dialog?.complete(t("saved"));
    if (!dialog?.preserveRoute)
      router.push(
        `/app/transactions/${result.entry.id}${returnQuery ? `?${returnQuery}` : ""}`,
      );
    router.refresh();
  }
  const field = (name: FormField, content: React.ReactNode, label?: string) => (
    <Field
      id={`entry-${name}`}
      label={label ?? t(name)}
      help={
        name === "amount" ? (
          <HelpPopover label={label ?? t(name)}>
            {x("formNote", { currency })}
          </HelpPopover>
        ) : name === "kind" && directed ? (
          <HelpPopover label={t(name)}>{x("kindNote")}</HelpPopover>
        ) : undefined
      }
      error={errors[name] && x(`error_${name}`)}
    >
      {content}
    </Field>
  );
  const select = (
    name:
      "kind" | "status" | "accountId" | "destinationAccountId" | "categoryId",
    options: SelectOption[],
    disabled = false,
  ) => (
    <Controller
      control={formControl}
      name={name}
      render={({ field: selection }) => (
        <Select
          name={selection.name}
          ref={selection.ref}
          value={selection.value ?? ""}
          onValueChange={selection.onChange}
          onBlur={selection.onBlur}
          disabled={disabled}
          options={options}
        />
      )}
    />
  );
  return (
    <>
      <form
        method="post"
        noValidate
        className="@container space-y-4"
        onSubmit={(event) => {
          void handleSubmit(async (values) => {
            const splitting = categorized && !!parts;
            setSplitError(false);
            if (splitting && !splitBalance(values.amount, parts).ready) {
              setSplitError(true);
              return;
            }
            const input = {
              ...values,
              accountId: effectiveAccountId,
              currency,
              kind: entry?.kind ?? values.kind,
              amount: normalizeAmount(values.amount),
              categoryId:
                categorized && !splitting ? values.categoryId || null : null,
              tagIds: values.tagIds ?? [],
              destinationAccountId:
                kind === "transfer"
                  ? values.destinationAccountId || null
                  : null,
              destinationDate:
                kind === "transfer" ? values.destinationDate || null : null,
              direction: directed ? (values.direction ?? "in") : null,
              destinationCurrency: crossCurrency ? destinationCurrency : null,
              destinationAmount: crossCurrency
                ? normalizeAmount(values.destinationAmount ?? "")
                : null,
              splits: splitting
                ? parts.map((part) => ({
                    ...(part.id ? { id: part.id } : {}),
                    categoryId: part.categoryId || null,
                    amount: normalizeAmount(part.amount),
                    note: part.note.trim(),
                  }))
                : null,
            };
            const parsed = detailsSchema.safeParse(input);
            if (!parsed.success) {
              const fields = parsed.error.issues.map(
                (issue) =>
                  (issue.path[0] ?? "destinationAccountId") as FormField,
              );
              for (const name of fields) setError(name, { type: "validate" });
              requestAnimationFrame(() => setFocus(fields[0] ?? "description"));
              return;
            }
            if (entry?.reconciliationId) {
              setConfirming(parsed.data);
              return;
            }
            requestId.current ??= crypto.randomUUID();
            const result = await mutation.send(
              entry ? `/api/ledger/entries/${entry.id}` : "/api/ledger/entries",
              entry ? "PATCH" : "POST",
              entry
                ? { version: entry.version, details: parsed.data }
                : { requestId: requestId.current, details: parsed.data },
            );
            if (result) finish(result);
          })(event);
        }}
      >
        {entry?.reconciliationId && (
          <Notice tone="warning" role="note">
            {x("editReconciledNote")}
          </Notice>
        )}
        <fieldset disabled={!ready || mutation.pending} className="space-y-4">
          <legend className="sr-only">{t(entry ? "edit" : "new")}</legend>
          <div className="grid gap-4 @md:grid-cols-2">
            {field(
              "kind",
              select(
                "kind",
                kinds.map((k) => ({ value: k, label: t(`kindOne_${k}`) })),
                !!entry,
              ),
            )}
            {field(
              "status",
              select(
                "status",
                statuses.map((s) => ({ value: s, label: t(s) })),
              ),
            )}
            {directed && (
              <div className="min-w-0 @md:col-span-2">
                <fieldset className="min-w-0">
                  <FieldLegend>{t("direction")}</FieldLegend>
                  <SegmentedControl
                    {...register("direction")}
                    fill
                    className="max-w-xs"
                    options={[
                      { value: "in", label: x("directionIn") },
                      { value: "out", label: x("directionOut") },
                    ]}
                  />
                </fieldset>
              </div>
            )}
            {field(
              "amount",
              <Controller
                control={formControl}
                name="amount"
                render={({ field }) => (
                  <MoneyInput
                    ref={field.ref}
                    name={field.name}
                    value={field.value ?? ""}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    currency={currency}
                    autoComplete="off"
                  />
                )}
              />,
              x("amountIn", { currency }),
            )}
            {field(
              "date",
              <DateField {...register("date")} />,
              t(kind === "transfer" ? "transferDate" : "date"),
            )}
            {field(
              "accountId",
              select(
                "accountId",
                [
                  { value: "", label: t("select") },
                  ...accounts.map((a) => ({
                    value: a.id,
                    label: `${a.nickname}${a.archived ? ` (${t("archived")})` : ""}`,
                  })),
                ],
                !!fixedAccountId,
              ),
              kind === "transfer" ? t("accountId") : x("account"),
            )}
            {kind === "transfer" && (
              <>
                {field(
                  "destinationAccountId",
                  select("destinationAccountId", [
                    { value: "", label: t("select") },
                    ...accounts.map((a) => ({
                      value: a.id,
                      label: a.nickname,
                    })),
                  ]),
                )}
                {field(
                  "destinationDate",
                  <DateField {...register("destinationDate")} />,
                )}
                {crossCurrency &&
                  field(
                    "destinationAmount",
                    <Controller
                      control={formControl}
                      name="destinationAmount"
                      render={({ field }) => (
                        <MoneyInput
                          ref={field.ref}
                          name={field.name}
                          value={field.value ?? ""}
                          onValueChange={field.onChange}
                          onBlur={field.onBlur}
                          currency={destinationCurrency}
                          autoComplete="off"
                        />
                      )}
                    />,
                    x("destinationAmountIn", { currency: destinationCurrency }),
                  )}
              </>
            )}
          </div>
          {beforeOpening.map(({ id, nickname, opening }) => (
            <Notice key={id} tone="warning" role="status">
              {x("beforeOpening", {
                account: nickname,
                date: format.dateTime(new Date(`${opening}T12:00:00Z`), {
                  dateStyle: "medium",
                  timeZone: "UTC",
                }),
              })}
            </Notice>
          ))}
          {!entry && kind === "expense" && !fixedAccountId && (
            <p className="text-xs leading-4 text-muted-foreground">
              {x("cardPurchaseHint")}{" "}
              <Link
                href="/app/cards"
                className="font-medium text-primary hover:underline"
              >
                {x("cardPurchaseLink")}
              </Link>
            </p>
          )}
          {field(
            "description",
            <Input
              maxLength={160}
              autoComplete="off"
              {...register("description")}
            />,
          )}
          {field(
            "payee",
            <Controller
              control={formControl}
              name="payee"
              render={({ field }) => (
                <PayeeInput
                  ref={field.ref}
                  name={field.name}
                  value={field.value ?? ""}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  onChoose={({ categories }) => {
                    if (kind !== "income" && kind !== "expense") return;
                    const current = getValues("categoryId");
                    const usual = categories[kind];
                    // Fills only what the person left empty, or what an earlier name had filled.
                    if (parts || (current && current !== payeeCategory)) return;
                    if (
                      !usual ||
                      !labels.some(
                        ({ id, type }) => id === usual && type === "category",
                      )
                    ) {
                      if (current) setValue("categoryId", null);
                      setPayeeCategory(null);
                      return;
                    }
                    setValue("categoryId", usual, { shouldDirty: true });
                    setPayeeCategory(usual);
                  }}
                />
              )}
            />,
          )}
          {categorized &&
            (parts ? (
              <SplitEditor
                total={total}
                currency={currency}
                parts={parts}
                categories={categoryOptions}
                showError={splitError}
                onChange={setParts}
                onRemove={() => {
                  setParts(null);
                  setSplitError(false);
                }}
              />
            ) : (
              <div className="min-w-0">
                {field("categoryId", select("categoryId", categoryOptions))}
                <p role="status" className={cn(fieldHint, "empty:hidden")}>
                  {payeeCategory && categoryId === payeeCategory
                    ? payees("categoryFilled")
                    : ""}
                </p>
                {categoryOptions.length === 1 && (
                  <div className="mt-2">
                    <StarterCategories />
                  </div>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ms-2.5 mt-1"
                  onClick={() =>
                    setParts([
                      {
                        key: crypto.randomUUID(),
                        categoryId: getValues("categoryId") ?? "",
                        amount: "",
                        note: "",
                      },
                      {
                        key: crypto.randomUUID(),
                        categoryId: "",
                        amount: "",
                        note: "",
                      },
                    ])
                  }
                >
                  <Split aria-hidden="true" />
                  {x("splitStart")}
                </Button>
              </div>
            ))}
          <Disclosure
            summary={t("moreDetails")}
            open={
              !!(
                entry?.notes ||
                entry?.tagIds.length ||
                errors.notes ||
                errors.tagIds
              )
            }
          >
            <div className="space-y-3.5">
              {labels.some((label) => label.type === "tag") && (
                <fieldset>
                  <FieldLegend className="mb-0.5">{t("tags")}</FieldLegend>
                  <div className="flex flex-wrap gap-x-4">
                    {labels
                      .filter((l) => l.type === "tag")
                      .map((l) => (
                        <Checkbox
                          key={l.id}
                          value={l.id}
                          {...register("tagIds")}
                          label={
                            <span className="flex items-center gap-2">
                              <LabelIcon
                                icon={l.icon ?? defaultLabelIcon(l.type)}
                              />
                              <span className="break-words">{l.name}</span>
                            </span>
                          }
                        />
                      ))}
                  </div>
                </fieldset>
              )}
              <Link
                href="/app/organization"
                className="inline-flex min-h-11 items-center text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-6"
              >
                {t("organization")}
              </Link>
              {field(
                "notes",
                <Textarea maxLength={500} rows={2} {...register("notes")} />,
              )}
            </div>
          </Disclosure>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
            {dialog ? (
              <Button
                variant="outline"
                onClick={dialog.close}
                disabled={mutation.pending}
              >
                {t("cancel")}
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link
                  href={`${entry ? `/app/transactions/${entry.id}` : "/app/transactions"}${returnQuery ? `?${returnQuery}` : ""}`}
                >
                  {t("cancel")}
                </Link>
              </Button>
            )}
            <Button
              type="submit"
              disabled={mutation.pending}
              aria-busy={mutation.pending}
            >
              {t(mutation.pending ? "saving" : "save")}
            </Button>
          </div>
        </fieldset>
        <MutationError
          error={mutation.error}
          reviewHref={entry ? `/app/transactions/${entry.id}` : undefined}
        />
      </form>
      {entry && confirming !== null && (
        <ConfirmDialog<{ entry: { id: string } }>
          open
          onOpenChange={(open) => {
            if (!open) setConfirming(null);
          }}
          title={x("editReconciledTitle")}
          description={x("editReconciledConfirmNote")}
          confirmLabel={x("editReconciledConfirm")}
          error={<MutationError error={mutation.error} />}
          onConfirm={async () =>
            (await mutation.send(`/api/ledger/entries/${entry.id}`, "PATCH", {
              version: entry.version,
              details: confirming,
              confirmReconciled: true,
            })) ?? false
          }
          onComplete={finish}
        />
      )}
    </>
  );
}
