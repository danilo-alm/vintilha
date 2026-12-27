import { View } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useDayMonth } from "@/lib/use-day-month";
import {
  statementOfToday,
  type CardAnswers,
} from "@/modules/cards/read-models/card-answers";
import { FieldGroup, TextField } from "~/forms/fields";
import { StateDot } from "~/ui/charts";
import { Text } from "~/ui/text";

type Change = (patch: Partial<CardAnswers>) => void;
const digits = (text: string) => text.replace(/\D/gu, "");

/** The name and the two days of the bill, with what they mean for a purchase made today. */
export function StatementDays({
  answers,
  today,
  effect = true,
  errorOf,
  onChange,
}: {
  answers: CardAnswers;
  today: string;
  /** Writes when a purchase of today is due. */
  effect?: boolean;
  errorOf: (field: string) => string | null;
  onChange: Change;
}) {
  const t = useTranslations("Cards");
  const day = useDayMonth();
  const dated = effect ? statementOfToday(answers, today) : null;
  return (
    <View style={{ gap: spacing[2] }}>
      <FieldGroup note={dated ? undefined : t("dayHint")}>
        <TextField
          label={t("nameLine")}
          accessibilityLabel={t("nickname")}
          maxLength={80}
          autoComplete="off"
          returnKeyType="done"
          value={answers.nickname}
          onChangeText={(nickname) => onChange({ nickname })}
          error={errorOf("nickname")}
        />
        {(["closingDay", "dueDay"] as const).map((field) => (
          <TextField
            key={field}
            label={t(field === "closingDay" ? "closesOnDay" : "dueOnDay")}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="1–31"
            value={answers[field]}
            onChangeText={(text) => onChange({ [field]: digits(text) })}
            error={errorOf(field)}
          />
        ))}
      </FieldGroup>
      {dated && (
        <View
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingHorizontal: spacing[4],
          }}
        >
          <StateDot state="plan" />
          <Text size="small" style={{ flex: 1 }}>
            {t("purchasesUntil", {
              closing: day(dated.closing),
              due: day(dated.due),
            })}
          </Text>
        </View>
      )}
    </View>
  );
}

export function EndingField({
  answers,
  error,
  onChange,
  placeholder,
}: {
  answers: CardAnswers;
  error: string | null;
  onChange: Change;
  placeholder: string;
}) {
  const t = useTranslations("Cards");
  return (
    <TextField
      label={t("endingLine")}
      accessibilityHint={t("last4Hint")}
      placeholder={placeholder}
      keyboardType="number-pad"
      maxLength={4}
      value={answers.last4}
      onChangeText={(last4) => onChange({ last4: digits(last4) })}
      error={error}
    />
  );
}
