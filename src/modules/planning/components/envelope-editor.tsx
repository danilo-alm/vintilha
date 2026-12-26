"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive } from "lucide-react";
import { ActionButton } from "@/components/forms/action-button";
import { answerLines, MenuLine } from "@/components/forms/answer-lines";
import { BigMoney } from "@/components/forms/big-money";
import { FieldControl } from "@/components/forms/field-control";
import { OneScreenForm } from "@/components/forms/one-screen-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Input } from "@/components/ui/input";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";

const review = "/app/planning/budgets/envelopes";
type Option = { id: string; name: string };
export interface EnvelopeOption extends Option {
  version: number;
  /** What it already received in the month. */
  assigned: string;
}

function useDone() {
  const t = useTranslations("Planning");
  const router = useRouter();
  const dialog = useFormDialog();
  return () => {
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
    router.refresh();
  };
}

/** What the envelope is for, which spending leaves it and, for a new one, how much it starts with. */
export function EnvelopeForm({
  envelope,
  start,
  month,
  monthLabel,
  categories,
}: {
  envelope?: Option & { version: number; categoryIds: readonly string[] };
  /** A limit that the new envelope starts from. */
  start?: { name: string; categoryId: string; limit: string };
  month: string;
  monthLabel: string;
  categories: readonly Option[];
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const done = useDone();
  const { pending, error, send, create } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  /** Already created, when only its amount was refused: a second attempt does not create another. */
  const created = useRef<{ id: string; version: number } | null>(null);
  const [name, setName] = useState(envelope?.name ?? start?.name ?? "");
  const [chosen, setChosen] = useState(
    envelope?.categoryIds.join("|") ?? start?.categoryId ?? "",
  );
  const [amount, setAmount] = useState(start?.limit ?? "");
  const [refused, setRefused] = useState(false);
  const save = async (form: HTMLFormElement) => {
    if (!name.trim()) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const details = {
      name: name.trim(),
      categoryIds: chosen.split("|").filter(Boolean),
    };
    if (envelope) {
      const saved = await send(
        `/api/planning/envelopes/${envelope.id}`,
        "PATCH",
        { action: "edit", version: envelope.version, ...details },
      );
      if (saved) done();
      return;
    }
    if (!created.current) {
      const saved = await create("/api/planning/envelopes", details, requestId);
      if (!saved) return;
      created.current = {
        id: saved.envelope?.id ?? requestId,
        version: saved.envelope?.version ?? 1,
      };
    }
    const first = positiveAmount(amount);
    if (
      first &&
      !(await send(`/api/planning/envelopes/${created.current.id}`, "PATCH", {
        action: "allocate",
        version: created.current.version,
        month,
        amount: first,
      }))
    )
      return;
    done();
  };
  return (
    <OneScreenForm
      legend={envelope ? `${t("edit")}: ${envelope.name}` : x("envelopeNew")}
      submitLabel={envelope ? t("saveChanges") : x("envelopeCreate")}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={(form) => void save(form)}
    >
      <Field
        label={t("name")}
        error={refused && !name.trim() && p("nameError")}
      >
        <Input
          maxLength={80}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      {!envelope && (
        <Field label={p("envelopeStart", { month: monthLabel })}>
          <BigMoney
            currency="BRL"
            autoComplete="off"
            value={amount}
            onValueChange={setAmount}
          />
        </Field>
      )}
      <FieldControl
        id="envelope-categories"
        field={{
          name: "categoryIds",
          label: x("envelopeCategories"),
          type: "multi",
          hint: x("envelopeCategoriesHint"),
          options: categories.map((c) => ({ value: c.id, label: c.name })),
        }}
        value={chosen}
        onChange={(value) => setChosen(String(value))}
      />
    </OneScreenForm>
  );
}

/** How much one envelope has in the month: the amount takes the place of the one before. */
export function DistributeForm({
  envelopes,
  month,
  monthLabel,
}: {
  envelopes: readonly EnvelopeOption[];
  month: string;
  monthLabel: string;
}) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const t = useTranslations("Planning");
  const done = useDone();
  const { pending, error, send } = useMutation();
  const [id, setId] = useState(envelopes[0]!.id);
  const [typed, setTyped] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const envelope = envelopes.find((one) => one.id === id)!;
  const value = typed ?? envelope.assigned;
  const amount = normalizeAmount(value);
  const valid = /^\d+(\.\d{1,2})?$/.test(amount);
  return (
    <OneScreenForm
      legend={x("envelopeAllocate")}
      submitLabel={x("envelopeAllocate")}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={(form) => {
        if (!valid) {
          setRefused(true);
          focusFirstInvalid(form);
          return;
        }
        void send(`/api/planning/envelopes/${id}`, "PATCH", {
          action: "allocate",
          version: envelope.version,
          month,
          amount,
        }).then((saved) => saved && done());
      }}
    >
      <ul className={answerLines}>
        <MenuLine
          name="envelope"
          label={p("envelope")}
          options={envelopes.map((one) => ({ value: one.id, label: one.name }))}
          value={id}
          onChoose={(next) => {
            setId(next);
            setTyped(null);
          }}
        />
      </ul>
      <Field
        label={p("envelopeTotalIn", { month: monthLabel })}
        hint={p("envelopeTotalNote")}
        error={refused && !valid && t("invalidField")}
      >
        <BigMoney
          currency="BRL"
          autoComplete="off"
          value={value}
          onValueChange={setTyped}
        />
      </Field>
    </OneScreenForm>
  );
}

/** From one envelope to another, without changing what was distributed in total. */
export function MoveForm({
  envelopes,
  month,
  monthLabel,
}: {
  envelopes: readonly EnvelopeOption[];
  month: string;
  monthLabel: string;
}) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const done = useDone();
  const { pending, error, send } = useMutation();
  const [fromId, setFrom] = useState(envelopes[0]!.id);
  const [toId, setTo] = useState(envelopes[1]!.id);
  const [value, setValue] = useState("");
  const [refused, setRefused] = useState(false);
  const from = envelopes.find((one) => one.id === fromId)!;
  const amount = positiveAmount(value);
  const options = (except: string) =>
    envelopes
      .filter((one) => one.id !== except)
      .map((one) => ({ value: one.id, label: one.name }));
  return (
    <OneScreenForm
      legend={p("envelopeMove")}
      submitLabel={p("moveSubmit")}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={(form) => {
        if (!amount) {
          setRefused(true);
          focusFirstInvalid(form);
          return;
        }
        void send(`/api/planning/envelopes/${fromId}`, "PATCH", {
          action: "move",
          version: from.version,
          month,
          amount,
          toId,
        }).then((saved) => saved && done());
      }}
    >
      <Field
        label={p("howMuch")}
        error={refused && !amount && cards("amountError")}
      >
        <BigMoney
          currency="BRL"
          autoComplete="off"
          value={value}
          onValueChange={setValue}
        />
      </Field>
      <ul className={answerLines}>
        <MenuLine
          name="from"
          label={p("moveFrom")}
          options={envelopes.map((one) => ({ value: one.id, label: one.name }))}
          value={fromId}
          onChoose={(next) => {
            setFrom(next);
            if (next === toId)
              setTo(envelopes.find((one) => one.id !== next)!.id);
          }}
        />
        <MenuLine
          name="toId"
          label={p("moveTo")}
          options={options(fromId)}
          value={toId}
          onChoose={setTo}
        />
      </ul>
      <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
        {x("envelopeMoveNote", { month: monthLabel })}
      </p>
    </OneScreenForm>
  );
}

/** Changing or archiving one envelope, in the line that it opens. */
export function EnvelopeActions({
  envelope,
  month,
  monthLabel,
  categories,
}: {
  envelope: Option & { version: number; categoryIds: readonly string[] };
  month: string;
  monthLabel: string;
  categories: readonly Option[];
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const router = useRouter();
  const { error, send } = useMutation();
  const [archiving, setArchiving] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FormDialog
        title={`${t("edit")}: ${envelope.name}`}
        triggerLabel={t("edit")}
        triggerVariant="soft"
        triggerSize="sm"
        triggerIcon="none"
      >
        <EnvelopeForm
          envelope={envelope}
          month={month}
          monthLabel={monthLabel}
          categories={categories}
        />
      </FormDialog>
      <Button
        ref={button}
        variant="text"
        size="sm"
        onClick={() => setArchiving(true)}
      >
        <Archive aria-hidden="true" />
        {t("archive")}
      </Button>
      {archiving && (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setArchiving(false);
          }}
          returnFocusRef={button}
          title={x("envelopeArchiveTitle", { name: envelope.name })}
          description={x("envelopeArchiveNote")}
          confirmLabel={t("archive")}
          error={
            error ? (
              <MutationError error={error} reviewHref={review} />
            ) : undefined
          }
          onConfirm={async () =>
            (await send(`/api/planning/envelopes/${envelope.id}`, "PATCH", {
              action: "archive",
              version: envelope.version,
              archived: true,
            })) ?? false
          }
          onComplete={() => router.refresh()}
        />
      )}
    </div>
  );
}

export function RestoreEnvelope({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const t = useTranslations("Planning");
  return (
    <ActionButton
      endpoint={`/api/planning/envelopes/${id}`}
      body={{ action: "archive", version, archived: false }}
      label={t("restore")}
      reviewHref={review}
    />
  );
}
