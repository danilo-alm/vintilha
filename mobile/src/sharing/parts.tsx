import type { ReactNode } from "react";
import { View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { me } from "@/modules/sharing/domain/sharing";
import { Money, Text } from "~/ui/text";

/** "26 de dez. de 2026", as the web writes the days of a split. */
export function useSharingDay() {
  const { dateTime } = useFormatter();
  return (value: string) =>
    dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
}

/** The owner of the space is "Você"; anyone else is only a name. */
export function usePersonName() {
  const t = useTranslations("Sharing");
  return (person: string) => (person === me ? t("you") : person);
}

/** Who owes whom, with the amount inside the sentence. */
export function OwesLine({
  person,
  amount,
  iPaid,
}: {
  person: string;
  amount: string;
  iPaid: boolean;
}) {
  const t = useTranslations("Sharing");
  return (
    <Text size="small" tone="muted-foreground">
      {t.rich(iPaid ? "personOwes" : "iOwePerson", {
        name: person,
        value: () => (
          <Money
            key="value"
            value={amount}
            size="small"
            weight="semibold"
            inline
          />
        ),
      })}
    </Text>
  );
}

/** Amounts side by side, each under its name; they go to another line before they shrink. */
export function Figures({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: spacing[5],
        rowGap: spacing[2],
      }}
    >
      {children}
    </View>
  );
}
export function Figure({
  label,
  help,
  value,
  strong = false,
  tone,
}: {
  label: string;
  help?: ReactNode;
  value: string;
  strong?: boolean;
  tone?: "auto";
}) {
  return (
    <View style={{ gap: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text size="small" tone="muted-foreground">
          {label}
        </Text>
        {help}
      </View>
      <Money
        value={value}
        tone={tone}
        weight={strong ? "semibold" : "medium"}
      />
    </View>
  );
}
