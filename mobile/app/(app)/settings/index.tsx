import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { NotificationsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { FieldGroup, Segmented, SwitchField } from "~/forms/fields";
import { openWeb } from "~/session/web";
import { useProfile } from "~/settings/profile";
import { IconTile, Sign } from "~/ui/icon";
import { Badge, Card, Notice, Row, Screen } from "~/ui/layout";
import {
  usePreferences,
  type ContrastChoice,
  type ThemeChoice,
} from "~/ui/preferences";
import { Text } from "~/ui/text";

const External = () => (
  <Sign name={{ ios: "arrow.up.right", android: "open_in_new" }} size={13} />
);

function Heading({ children }: { children: string }) {
  return (
    <Text
      size="small"
      weight="medium"
      tone="muted-foreground"
      accessibilityRole="header"
      style={{ paddingHorizontal: spacing[4], paddingTop: 6 }}
    >
      {children}
    </Text>
  );
}

/** The account is of the person; how the app looks belongs to this device. */
export default function Settings() {
  const t = useTranslations("Settings");
  const common = useTranslations("Common");
  const mobile = useTranslations("Mobile");
  const overview = useTranslations("OverviewExtras");
  const profile = useProfile();
  const { theme, contrast, locale, hidden, set } = usePreferences();
  const choice = <T extends string>(
    label: string,
    value: T,
    options: readonly { value: T; label: string }[],
    onChange: (value: T) => void,
  ) => (
    <View
      style={{
        paddingHorizontal: spacing[4],
        paddingVertical: spacing[3],
        gap: spacing[2],
      }}
    >
      <Text size="field">{label}</Text>
      <Segmented
        label={label}
        options={options}
        value={value}
        onChange={onChange}
      />
    </View>
  );
  return (
    <>
      <Stack.Screen options={{ title: mobile("settings") }} />
      <Screen refreshable={false}>
        {profile.error && (
          <Notice
            tone="danger"
            action={{
              title: overview("retry"),
              onPress: () => void profile.refetch(),
            }}
          >
            {overview("loadError")}
          </Notice>
        )}
        <View style={{ gap: 6 }}>
          <Heading>{t("profile")}</Heading>
          <Card flush>
            <Row
              title={t("name")}
              value={
                <Text
                  tone="muted-foreground"
                  numberOfLines={1}
                  style={{ maxWidth: 200 }}
                >
                  {profile.data?.name ?? ""}
                </Text>
              }
              href="/sheet/settings/name"
            />
            <Row title={t("email")} note={profile.data?.email} last />
          </Card>
        </View>
        <View style={{ gap: 6 }}>
          <Heading>{t("security")}</Heading>
          <Card flush>
            <Row
              title={t("changePassword")}
              note={t("passwordNote")}
              href="/sheet/settings/password"
            />
            <Row
              title={t("twoFactor")}
              accessibilityLabel={`${t("twoFactor")}. ${mobile("openOnWeb")}`}
              note={
                profile.data && (
                  <View style={{ paddingTop: 4 }}>
                    <Badge
                      tone={
                        profile.data.twoFactorEnabled ? "success" : "neutral"
                      }
                    >
                      {t(
                        profile.data.twoFactorEnabled
                          ? "twoFactorActive"
                          : "twoFactorInactive",
                      )}
                    </Badge>
                  </View>
                )
              }
              value={<External />}
              chevron={false}
              onPress={() => openWeb("/app/settings")}
              last
            />
          </Card>
        </View>
        <FieldGroup title={t("display")}>
          {choice<ThemeChoice>(
            common("theme"),
            theme,
            [
              { value: "system", label: common("system") },
              { value: "light", label: common("light") },
              { value: "dark", label: common("dark") },
            ],
            (value) => set({ theme: value }),
          )}
          {choice<ContrastChoice>(
            common("contrast"),
            contrast,
            [
              { value: "system", label: common("contrastSystem") },
              { value: "standard", label: common("contrastStandard") },
              { value: "more", label: common("contrastMore") },
            ],
            (value) => set({ contrast: value }),
          )}
          {choice(
            common("language"),
            locale,
            [
              { value: "pt-BR", label: common("portuguese") },
              { value: "en", label: common("english") },
            ],
            (value) => set({ locale: value }),
          )}
          <SwitchField
            label={common("hideValues")}
            value={hidden}
            onChange={(value) => set({ hidden: value })}
          />
        </FieldGroup>
        <View style={{ gap: 6 }}>
          <Heading>{t("more")}</Heading>
          <Card flush>
            <Row
              lead={<IconTile icon={NotificationsIcon} />}
              title={t("shortcutNotifications")}
              note={t("shortcutNotificationsNote")}
              href="/notifications/preferences"
            />
            <Row
              title={t("tab_api")}
              accessibilityLabel={`${t("tab_api")}. ${mobile("openOnWeb")}`}
              value={<External />}
              chevron={false}
              onPress={() => openWeb("/app/settings/api")}
              last
            />
          </Card>
        </View>
      </Screen>
    </>
  );
}
