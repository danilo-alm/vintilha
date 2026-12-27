import { useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useLocale } from "use-intl";
import { spacing } from "@/design/tokens";
import { moneyDecimalSeparator } from "@/lib/money-input";
import { useColors } from "~/ui/preferences";
import { useWrite } from "~/data/use-write";
import { DateField, FieldRow, SwitchField, TextField } from "./fields";
import { Sheet } from "./sheet";
import { Text } from "~/ui/text";

/**
 * The answers of a sheet, as text, and what the contract refuses of them. Nothing is refused on
 * screen before the first try to save.
 */
export function useAnswers<V extends object>(
  start: V | (() => V),
  problemsOf: (values: V) => readonly string[],
) {
  const [values, setValues] = useState(start);
  const [tried, setTried] = useState(false);
  const refused = tried ? problemsOf(values) : [];
  return {
    values,
    /** Always over the latest answers: a list that opens in another sheet answers later. */
    set: (patch: Partial<V>) =>
      setValues((current) => ({ ...current, ...patch })),
    refused,
    bad: (field: string, message: string) =>
      refused.includes(field) ? message : null,
    /** Whether it can be sent; from here on, what is wrong is marked. */
    ready() {
      setTried(true);
      const ok = problemsOf(values).length === 0;
      if (!ok)
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return ok;
    },
  };
}

/** A quantity or rate, exact text with as many places as the contract takes. */
export function DecimalField({
  value,
  onChange,
  placeholder = "0",
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Exact decimal text, as the value. */
  placeholder?: string;
  error?: string | null;
}) {
  const separator = moneyDecimalSeparator(useLocale());
  return (
    <TextField
      {...props}
      placeholder={placeholder.replace(".", separator)}
      keyboardType="decimal-pad"
      autoCorrect={false}
      value={value.replace(".", separator)}
      onChangeText={(text) => onChange(text.trim().replace(",", "."))}
    />
  );
}

/** A date that may be left out: the calendar only appears when it is wanted. */
export function OptionalDateField({
  label,
  value,
  start,
  onChange,
  ...props
}: {
  label: string;
  value: string;
  /** The day offered when it is turned on. */
  start: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  error?: string | null;
}) {
  return (
    <>
      <SwitchField
        label={label}
        value={!!value}
        onChange={(on) => onChange(on ? start : "")}
      />
      {!!value && (
        <DateField label="" value={value} onChange={onChange} {...props} />
      )}
    </>
  );
}

/** A fact in a form: read, not typed. */
export function StaticField({
  label,
  children,
}: {
  label: string;
  children: string;
}) {
  return (
    <FieldRow label={label}>
      <Text
        size="field"
        tone="muted-foreground"
        numberOfLines={2}
        style={{ flex: 1, textAlign: "right" }}
      >
        {children}
      </Text>
    </FieldRow>
  );
}

/** The sheet while what it changes is still being read. */
export function PendingSheet({ title }: { title: string }) {
  const colors = useColors();
  return (
    <Sheet title={title}>
      <View style={{ paddingVertical: spacing[8] }}>
        <ActivityIndicator color={colors["muted-foreground"]} />
      </View>
    </Sheet>
  );
}

/** The system asks before anything is deleted. */
export function confirmRemoval({
  title,
  note,
  confirm,
  cancel,
  onConfirm,
}: {
  title: string;
  note?: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
}) {
  Alert.alert(title, note, [
    { text: cancel, style: "cancel" },
    { text: confirm, style: "destructive", onPress: onConfirm },
  ]);
}

/** Saves a record, new or changed, and closes the sheet. */
export function useRecordWrite(url: string) {
  const router = useRouter();
  const { pending, error, send, create } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  return {
    pending,
    error,
    /** `action` goes with the change of the routes that ask for one. */
    async save(
      details: unknown,
      record?: { id: string; version: number },
      action?: "edit",
    ) {
      const saved = record
        ? await send(`${url}/${record.id}`, "PATCH", {
            action,
            version: record.version,
            details,
          })
        : await create(url, details, requestId);
      if (saved) router.back();
      return saved;
    },
    async remove(id: string, body: unknown = {}) {
      const removed = await send(`${url}/${id}`, "DELETE", body);
      if (removed) router.back();
      return removed;
    },
  };
}
