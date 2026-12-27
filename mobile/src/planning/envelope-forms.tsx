import { useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { useMonthName } from "@/lib/use-day-month";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { useWrite } from "~/data/use-write";
import { BigMoney, FieldGroup, SelectField, TextField } from "~/forms/fields";
import { confirmRemoval } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { MultiSelectField } from "./multi-select";
import { ActionRow, categoryOptions } from "./parts";

export type EnvelopesView = NonNullable<
  ReturnType<typeof usePlanningPage<"envelopes">>["data"]
>;
type EnvelopeRecord = EnvelopesView["items"][number]["envelope"];
const url = "/api/planning/envelopes";

/** The envelopes of the month in the address. */
export function useEnvelopes() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const { data, error } = usePlanningPage(
    "envelopes",
    month ? `month=${month}` : "",
  );
  return { data, failed: !!error };
}

/** What it is for, which spending leaves it and, for a new one, how much it starts with. */
export function EnvelopeForm({
  view,
  envelope,
  start,
}: {
  view: EnvelopesView;
  envelope?: EnvelopeRecord;
  /** A limit that the new envelope starts from. */
  start?: EnvelopesView["ideas"][number];
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const common = useTranslations("Common");
  const router = useRouter();
  const monthName = useMonthName();
  const saving = useWrite();
  const archiving = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  /** Already created, when only its amount was refused: trying again does not create another. */
  const created = useRef<{ id: string; version: number } | null>(null);
  const [name, setName] = useState(envelope?.name ?? start?.name ?? "");
  const [chosen, setChosen] = useState<readonly string[]>(
    envelope?.categoryIds ?? (start ? [start.categoryId] : []),
  );
  const [amount, setAmount] = useState(start?.limit ?? "");
  const [refused, setRefused] = useState(false);
  const save = async () => {
    if (!name.trim()) return setRefused(true);
    const details = { name: name.trim(), categoryIds: [...chosen] };
    if (envelope) {
      const saved = await saving.send(`${url}/${envelope.id}`, "PATCH", {
        action: "edit",
        version: envelope.version,
        ...details,
      });
      if (saved) router.back();
      return;
    }
    if (!created.current) {
      const saved = await saving.create(url, details, requestId);
      if (!saved) return;
      created.current = {
        id: saved.envelope?.id ?? requestId,
        version: saved.envelope?.version ?? 1,
      };
    }
    const first = positiveAmount(amount);
    if (
      first &&
      !(await saving.send(`${url}/${created.current.id}`, "PATCH", {
        action: "allocate",
        version: created.current.version,
        month: view.month,
        amount: first,
      }))
    )
      return;
    router.back();
  };
  return (
    <Sheet
      title={envelope?.name ?? x("envelopeNew")}
      onSave={() => void save()}
      saving={saving.pending || archiving.pending}
      error={saving.error ?? archiving.error}
    >
      {!envelope && (
        <BigMoney
          label={p("envelopeStart", { month: monthName(view.month) })}
          value={amount}
          autoFocus={false}
          onChange={setAmount}
        />
      )}
      <FieldGroup note={x("envelopeCategoriesHint")}>
        <TextField
          label={t("name")}
          maxLength={80}
          autoComplete="off"
          value={name}
          onChangeText={setName}
          error={refused && !name.trim() ? p("nameError") : null}
        />
        <MultiSelectField
          label={x("envelopeCategories")}
          options={categoryOptions(view.categories)}
          values={chosen}
          onChange={setChosen}
        />
      </FieldGroup>
      {envelope && (
        <FieldGroup>
          <ActionRow
            last
            title={t("archive")}
            icon={{ ios: "archivebox", android: "archive" }}
            pending={archiving.pending}
            onPress={() =>
              confirmRemoval({
                title: x("envelopeArchiveTitle", { name: envelope.name }),
                note: x("envelopeArchiveNote"),
                confirm: t("archive"),
                cancel: common("cancel"),
                onConfirm: async () => {
                  if (
                    await archiving.send(`${url}/${envelope.id}`, "PATCH", {
                      action: "archive",
                      version: envelope.version,
                      archived: true,
                    })
                  )
                    router.back();
                },
              })
            }
          />
        </FieldGroup>
      )}
    </Sheet>
  );
}

/** How much one envelope has in the month: the amount takes the place of the one before. */
export function DistributeForm({
  view,
  start,
}: {
  view: EnvelopesView;
  start?: string;
}) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const t = useTranslations("Planning");
  const router = useRouter();
  const monthName = useMonthName();
  const { pending, error, send } = useWrite();
  const [id, setId] = useState(start ?? view.items[0]!.envelope.id);
  const [typed, setTyped] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const { envelope, result } =
    view.items.find((one) => one.envelope.id === id) ?? view.items[0]!;
  const value = typed ?? result.assigned;
  const amount = normalizeAmount(value);
  const valid = /^\d+(\.\d{1,2})?$/.test(amount);
  return (
    <Sheet
      title={x("envelopeAllocate")}
      saving={pending}
      error={error}
      onSave={async () => {
        if (!valid) return setRefused(true);
        if (
          await send(`${url}/${envelope.id}`, "PATCH", {
            action: "allocate",
            version: envelope.version,
            month: view.month,
            amount,
          })
        )
          router.back();
      }}
    >
      <BigMoney
        label={p("envelopeTotalIn", { month: monthName(view.month) })}
        value={value}
        onChange={setTyped}
        error={refused && !valid ? t("invalidField") : null}
      />
      <FieldGroup note={p("envelopeTotalNote")}>
        <SelectField
          label={p("envelope")}
          options={optionsOf(view)}
          value={envelope.id}
          onChange={(next) => {
            setId(next);
            setTyped(null);
          }}
        />
      </FieldGroup>
    </Sheet>
  );
}

const optionsOf = (view: EnvelopesView, except?: string) =>
  view.items
    .filter(({ envelope }) => envelope.id !== except)
    .map(({ envelope }) => ({ value: envelope.id, label: envelope.name }));

/** From one envelope to another, without changing what was distributed in total. */
export function MoveForm({ view }: { view: EnvelopesView }) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const router = useRouter();
  const monthName = useMonthName();
  const { pending, error, send } = useWrite();
  const [fromId, setFrom] = useState(view.items[0]!.envelope.id);
  const [toId, setTo] = useState(view.items[1]!.envelope.id);
  const [value, setValue] = useState("");
  const [refused, setRefused] = useState(false);
  const amount = positiveAmount(value);
  const from = view.items.find(({ envelope }) => envelope.id === fromId);
  return (
    <Sheet
      title={p("envelopeMove")}
      saving={pending}
      error={error}
      onSave={async () => {
        if (!amount || !from) return setRefused(true);
        if (
          await send(`${url}/${fromId}`, "PATCH", {
            action: "move",
            version: from.envelope.version,
            month: view.month,
            amount,
            toId,
          })
        )
          router.back();
      }}
    >
      <BigMoney
        label={p("howMuch")}
        value={value}
        onChange={setValue}
        error={refused && !amount ? cards("amountError") : null}
      />
      <FieldGroup
        note={x("envelopeMoveNote", { month: monthName(view.month) })}
      >
        <SelectField
          label={p("moveFrom")}
          options={optionsOf(view)}
          value={fromId}
          onChange={(next) => {
            setFrom(next);
            if (next === toId)
              setTo(
                view.items.find(({ envelope }) => envelope.id !== next)!
                  .envelope.id,
              );
          }}
        />
        <SelectField
          label={p("moveTo")}
          options={optionsOf(view, fromId)}
          value={toId}
          onChange={setTo}
        />
      </FieldGroup>
    </Sheet>
  );
}
