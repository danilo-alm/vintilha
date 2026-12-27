import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useNavigation, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing, targets, type ColorToken } from "@/design/tokens";
import type { AccountView } from "@/modules/accounts/domain/account";
import { categoriesInOrder } from "@/modules/transactions/domain/categories";
import { useWrite } from "~/data/use-write";
import type { Option } from "~/forms/options";
import { Sheet } from "~/forms/sheet";
import {
  InstitutionMark,
  LabelIcon,
  Sign,
  type LabelIconName,
  type SymbolName,
} from "~/ui/icon";
import { Button, Card, Notice, Row } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

export const isZero = (value: string | null) =>
  value === null || /^-?0+(\.0+)?$/.test(value);

/** Names and values in two columns, for what is behind a line. */
export function Facts({
  items,
}: {
  items: readonly {
    key: string;
    label: string;
    value: ReactNode;
    wide?: boolean;
  }[];
}) {
  return (
    <View style={styles.facts}>
      {items.map(({ key, label, value, wide }) => (
        <View key={key} style={{ width: wide ? "100%" : "50%", paddingEnd: 8 }}>
          <Text size="small" tone="muted-foreground">
            {label}
          </Text>
          {typeof value === "string" ? (
            <Text weight="medium">{value}</Text>
          ) : (
            value
          )}
        </View>
      ))}
    </View>
  );
}

/** A line that opens what is behind it, in place. */
export function Expandable({
  children,
  content,
  last = false,
}: {
  children: ReactNode | ((open: boolean) => ReactNode);
  content: () => ReactNode;
  last?: boolean;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View
      style={
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.divider,
        }
      }
    >
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setOpen(!open);
        }}
        style={({ pressed }) => [styles.opener, pressed && { opacity: 0.6 }]}
      >
        {typeof children === "function" ? children(open) : children}
      </Pressable>
      {open && <View style={styles.opened}>{content()}</View>}
    </View>
  );
}

/** A block of which only the name and the sum are read, until the rest is asked for. */
export function Fold({
  title,
  note,
  last,
  children,
}: {
  title: string;
  note?: ReactNode;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <Expandable last={last} content={() => children}>
      {(open) => (
        <View style={styles.fold}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="semibold">{title}</Text>
            {typeof note === "string" ? (
              <Text size="small" tone="muted-foreground">
                {note}
              </Text>
            ) : (
              note
            )}
          </View>
          <Sign
            name={
              open
                ? { ios: "chevron.up", android: "keyboard_arrow_up" }
                : { ios: "chevron.down", android: "keyboard_arrow_down" }
            }
            size={12}
            tone="primary"
            weight="semibold"
          />
        </View>
      )}
    </Expandable>
  );
}

/** A compact button for a line; its area of touch is still 44 points high. */
export function SmallButton({
  title,
  onPress,
  pending,
  variant = "soft",
}: {
  title: string;
  onPress: () => void;
  pending?: boolean;
  variant?: "soft" | "ghost" | "danger";
}) {
  return (
    <Button
      title={title}
      variant={variant}
      pending={pending}
      onPress={onPress}
      style={{ minHeight: targets.touch, paddingHorizontal: spacing[4] }}
    />
  );
}

/** A choice in sight that opens its options. */
export function ChoiceChip({
  label,
  text,
  onPress,
}: {
  /** What is being chosen, for a screen reader. */
  label: string;
  text: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${text}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: colors.primary,
          backgroundColor: colors["primary-soft"],
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <Text weight="semibold" tone="primary" numberOfLines={1}>
        {text}
      </Text>
      <Sign
        name={{ ios: "chevron.down", android: "keyboard_arrow_down" }}
        size={11}
        tone="primary"
        weight="semibold"
      />
    </Pressable>
  );
}

/** Few usual answers in one tap. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: string;
  onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.chips}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.chip,
              {
                borderColor: on ? colors.primary : colors.input,
                backgroundColor: on ? colors["primary-soft"] : colors.card,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Text
              weight={on ? "semibold" : "regular"}
              tone={on ? "primary" : "foreground"}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Something else that can be done from a sheet, as a line of its own. */
export function ActionRow({
  title,
  icon,
  tone = "primary",
  pending = false,
  last = false,
  onPress,
}: {
  title: string;
  icon: SymbolName;
  tone?: ColorToken;
  pending?: boolean;
  last?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Row
      chevron={false}
      last={last}
      lead={
        pending ? (
          <ActivityIndicator color={colors[tone]} style={{ width: 18 }} />
        ) : (
          <Sign name={icon} size={18} tone={tone} />
        )
      }
      title={
        <Text size="field" tone={tone}>
          {title}
        </Text>
      }
      onPress={() => !pending && onPress()}
    />
  );
}

/** What was archived, closed until one asks for it, each item with its way back. */
export function Archived({
  title,
  items,
}: {
  title: string;
  items: readonly {
    id: string;
    name: string;
    label: string;
    url: string;
    body: unknown;
  }[];
}) {
  const flow = useTranslations("LedgerFlow");
  const { pending, error, send } = useWrite();
  const [active, setActive] = useState<string | null>(null);
  if (!items.length) return null;
  return (
    <Card style={{ paddingVertical: 4 }}>
      <Expandable
        last
        content={() => (
          <View>
            {error && <Notice tone="danger">{flow(error)}</Notice>}
            {items.map((item, index) => (
              <Row
                key={item.id}
                inset={false}
                last={index === items.length - 1}
                title={item.name}
                value={
                  <SmallButton
                    title={item.label}
                    pending={pending && active === item.id}
                    onPress={() => {
                      setActive(item.id);
                      void send(item.url, "PATCH", item.body);
                    }}
                  />
                }
              />
            ))}
          </View>
        )}
      >
        <View style={styles.archived}>
          <Sign name={{ ios: "archivebox", android: "archive" }} size={18} />
          <Text weight="medium" style={{ flex: 1 }}>
            {title}
          </Text>
          <Text tone="muted-foreground">{String(items.length)}</Text>
          <Sign
            name={{ ios: "chevron.down", android: "keyboard_arrow_down" }}
            size={12}
          />
        </View>
      </Expandable>
    </Card>
  );
}

export const accountOption = (
  account: Pick<AccountView, "id" | "nickname" | "institutionId" | "type">,
): Option => ({
  value: account.id,
  label: account.nickname,
  mark: (
    <InstitutionMark
      institutionId={account.institutionId}
      type={account.type}
      size={24}
    />
  ),
});

/** Categories with where each one belongs, so that two with the same name are told apart. */
export const categoryOptions = (
  categories: readonly {
    id: string;
    name: string;
    icon: LabelIconName;
    parentId: string | null;
  }[],
): Option[] =>
  categoriesInOrder(categories).map(({ id, path, icon }) => ({
    value: id,
    label: path,
    mark: <LabelIcon icon={icon} size={20} />,
  }));

/** Closes the whole sheet, from whichever of its steps. */
export function useCloseSheet() {
  const navigation = useNavigation();
  const router = useRouter();
  return () => {
    const parent = navigation.getParent();
    if (parent?.canGoBack()) parent.goBack();
    else router.back();
  };
}

/** A sheet whose item is not there, or not there yet. */
export function SheetWaiting({
  title,
  loading,
  failed,
}: {
  title: string;
  loading: boolean;
  failed: boolean;
}) {
  const flow = useTranslations("LedgerFlow");
  return (
    <Sheet title={title}>
      {failed ? (
        <Notice tone="danger">{flow("unavailable")}</Notice>
      ) : loading ? (
        <ActivityIndicator style={{ paddingVertical: spacing[8] }} />
      ) : (
        <Notice tone="warning">{flow("notFound")}</Notice>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing[3] },
  opener: { paddingVertical: 14, gap: spacing[2] },
  opened: { paddingBottom: spacing[4], gap: spacing[3] },
  chip: {
    minHeight: targets.touch,
    borderRadius: targets.touch,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  fold: { flexDirection: "row", alignItems: "center", gap: 12 },
  archived: { flexDirection: "row", alignItems: "center", gap: 10 },
});
