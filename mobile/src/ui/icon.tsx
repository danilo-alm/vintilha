import type { ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ColorToken } from "@/design/tokens";
import { radii } from "@/design/tokens";
import { BankIcon, type IconComponent } from "@/components/icons";
import { findInstitution } from "@/modules/institutions/catalog";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
import type { AccountType } from "@/modules/accounts/domain/account";
import { labelIcons } from "@/modules/transactions/components/label-icons";
import { institutionLogos } from "./institution-logos";
import { useColors } from "./preferences";

/** An icon of the product's own family (areas, concepts and categories). */
export function Icon({
  as,
  size = 20,
  tone = "foreground",
}: {
  as: IconComponent;
  size?: number;
  tone?: ColorToken;
}) {
  const colors = useColors();
  // The web's type speaks of classes; here the factory is `create-icon.tsx`.
  const Drawing = as as unknown as ComponentType<{
    size: number;
    color: string;
  }>;
  return <Drawing size={size} color={colors[tone]} />;
}

export type SymbolName = SymbolViewProps["name"];
/** A utility sign (arrow, close, edit): the system's own, SF Symbols or Material. */
export function Sign({
  name,
  size = 16,
  tone = "muted-foreground",
  weight = "medium",
}: {
  name: SymbolName;
  size?: number;
  tone?: ColorToken;
  weight?: SymbolViewProps["weight"];
}) {
  const colors = useColors();
  return (
    // The system would read the name of the drawing as part of the row it is in.
    <View aria-hidden>
      <SymbolView
        name={name}
        size={size}
        weight={weight}
        tintColor={colors[tone]}
        style={{ width: size, height: size }}
      />
    </View>
  );
}

export const Chevron = () => (
  <Sign
    name={{ ios: "chevron.right", android: "chevron_right" }}
    size={12}
    weight="semibold"
  />
);

export function IconTile({
  icon,
  size = 36,
  tone = "muted-foreground",
}: {
  icon: IconComponent;
  size?: number;
  tone?: ColorToken;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, backgroundColor: colors.subtle },
      ]}
    >
      <Icon as={icon} size={Math.round(size * 0.52)} tone={tone} />
    </View>
  );
}

export type LabelIconName = keyof typeof labelIcons;
export function LabelIcon({
  icon,
  size = 18,
  tone = "muted-foreground",
}: {
  icon: LabelIconName;
  size?: number;
  tone?: ColorToken;
}) {
  return <Icon as={labelIcons[icon]} size={size} tone={tone} />;
}
export const labelIconOf = (name: LabelIconName): IconComponent =>
  labelIcons[name];

/** The bank's unaltered logo on a white plate, or the icon of what the item is. */
export function InstitutionMark({
  institutionId,
  type,
  icon,
  size = 36,
}: {
  institutionId: string | null | undefined;
  /** Of the account, for when there is no logo. */
  type?: AccountType;
  icon?: IconComponent;
  size?: number;
}) {
  const colors = useColors();
  const bank = findInstitution(institutionId ?? null);
  const logo = bank && institutionLogos[bank.id];
  if (logo)
    return (
      <View
        style={[
          styles.tile,
          {
            width: size,
            height: size,
            borderRadius: size < 28 ? radii.md : radii.lg,
            backgroundColor: "#ffffff",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.divider,
          },
        ]}
      >
        <Image
          source={logo}
          contentFit="contain"
          style={{ width: size - 5, height: size - 5 }}
          accessible={false}
        />
      </View>
    );
  return (
    <IconTile
      icon={icon ?? (type && accountIcon({ type })) ?? BankIcon}
      size={size}
    />
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radii.lg,
  },
});
